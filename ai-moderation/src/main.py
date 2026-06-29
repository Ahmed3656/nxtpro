import logging
import os
import tempfile
from contextlib import asynccontextmanager

import torch
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, UploadFile, File

from src import football_processor as fp
from src.storage import fetch_video

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)
from src.schemas import (
    BatchItemResponse,
    BatchModerateResponse,
    ModerationDetails,
    ModerateVideoRequest,
    ModerateVideoResponse,
)

load_dotenv()

# ── Classification thresholds (configurable via .env) ──────────────────────
YOLO_BALL_THRESHOLD = float(os.getenv("YOLO_BALL_THRESHOLD", "0.4"))
YOLO_GOAL_THRESHOLD = float(os.getenv("YOLO_GOAL_THRESHOLD", "0.4"))
YOLO_PLAYER_THRESHOLD = float(os.getenv("YOLO_PLAYER_THRESHOLD", "0.5"))
YOLO_GREEN_THRESHOLD = float(os.getenv("YOLO_GREEN_THRESHOLD", "0.6"))
BIAS_STRENGTH = float(os.getenv("BIAS_STRENGTH", "0.3"))
FLAGGED_IRRELEVANT_THRESHOLD = float(os.getenv("FLAGGED_IRRELEVANT_THRESHOLD", "0.3"))

# ── Model registry (populated on startup) ──────────────────────────────────
_models: dict = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load AI models once at application startup."""
    _models["yolo"] = fp.load_yolo(fp.YOLO_MODEL_PATH)
    xclip_model, processor = fp.load_xclip(fp.XCLIP_MODEL_PATH)
    _models["xclip"] = xclip_model
    _models["processor"] = processor
    yield
    _models.clear()
    torch.cuda.empty_cache()


app = FastAPI(
    title="Football AI – Video Moderation Service",
    description="Determines whether a video is football-related and classifies its quality.",
    version="1.0.0",
    lifespan=lifespan,
)




def _classify(temp_path: str) -> ModerateVideoResponse:
    """Run the full YOLO → X-CLIP pipeline and return a structured response."""

    # ── Stage 1: YOLO object-detection filter ──────────────────────────────
    yolo_passed, yolo_info = fp.yolo_filter(
        temp_path,
        _models["yolo"],
        YOLO_BALL_THRESHOLD,
        YOLO_GOAL_THRESHOLD,
        YOLO_PLAYER_THRESHOLD,
        YOLO_GREEN_THRESHOLD,
        num_debug=4,
        rotation="0",
    )

    if not yolo_passed:
        return ModerateVideoResponse(
            verdict="rejected",
            confidence=1.0,
            is_football_related=False,
            inappropriate_content=False,
            flags=[],
            details=ModerationDetails(spam=1.0),
            professional_status="irrelevant",
        )

    # ── Stage 2: X-CLIP neural classification ──────────────────────────────
    (
        _, _, _, _, _, final_avg,
        _bias_applied, _bias_txt, _, _
    ) = fp.extract_and_predict_clips(
        temp_path,
        _models["xclip"],
        _models["processor"],
        _models["yolo"],
        num_samples=4,
        rotation="0",
        ball_t=YOLO_BALL_THRESHOLD,
        goal_t=YOLO_GOAL_THRESHOLD,
        player_t=YOLO_PLAYER_THRESHOLD,
        green_t=YOLO_GREEN_THRESHOLD,
        bias_strength=BIAS_STRENGTH,
    )

    scores = final_avg.tolist()  # [irrelevant, non-professional, professional]
    winner_idx = int(final_avg.argmax().item())
    confidence = float(scores[winner_idx])
    irrelevant_score = float(scores[0])

    # ── Map class indices to response fields ───────────────────────────────
    PROFESSIONAL_STATUS_MAP = {0: "irrelevant", 1: "non-professional", 2: "professional"}
    professional_status = PROFESSIONAL_STATUS_MAP[winner_idx]

    flags: list[str] = []

    if winner_idx == 0:
        verdict = "rejected"
        is_football_related = False
    elif irrelevant_score >= FLAGGED_IRRELEVANT_THRESHOLD:
        verdict = "flagged"
        is_football_related = True
        flags.append("high_irrelevant_confidence")
    else:
        verdict = "approved"
        is_football_related = True

    return ModerateVideoResponse(
        verdict=verdict,
        confidence=round(confidence, 4),
        is_football_related=is_football_related,
        inappropriate_content=False,
        flags=flags,
        details=ModerationDetails(spam=round(irrelevant_score, 4)),
        professional_status=professional_status,
    )


# ── Endpoint ───────────────────────────────────────────────────────────────
@app.post("/moderate-video", response_model=ModerateVideoResponse)
def moderate_video(body: ModerateVideoRequest):
    """Analyse an uploaded video and return a moderation verdict."""
    temp_path: str | None = None
    try:
        fd, temp_path = tempfile.mkstemp(suffix=".mp4")
        os.close(fd)

        fetch_video(str(body.video_url), temp_path)
        return _classify(temp_path)

    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Video could not be retrieved: {exc}",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Video processing error: {exc}",
        )
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


@app.post("/moderate-video-upload", response_model=ModerateVideoResponse)
def moderate_video_upload(file: UploadFile = File(...)):
    """Upload a video file directly and return a moderation verdict."""
    temp_path: str | None = None
    try:
        fd, temp_path = tempfile.mkstemp(suffix=".mp4")
        os.close(fd)

        with open(temp_path, "wb") as f:
            for chunk in file.file:
                f.write(chunk)

        size = os.path.getsize(temp_path)
        logger.info("Uploaded file: %s (%d bytes)", file.filename, size)
        return _classify(temp_path)

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Video processing error: {exc}",
        )
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


@app.post("/moderate-videos-upload", response_model=BatchModerateResponse)
def moderate_videos_upload(files: list[UploadFile] = File(...)):
    """Upload multiple video files and return moderation verdicts for each."""
    results: list[BatchItemResponse] = []

    for file in files:
        temp_path: str | None = None
        try:
            fd, temp_path = tempfile.mkstemp(suffix=".mp4")
            os.close(fd)

            with open(temp_path, "wb") as f:
                for chunk in file.file:
                    f.write(chunk)

            size = os.path.getsize(temp_path)
            logger.info("Batch file: %s (%d bytes)", file.filename, size)
            result = _classify(temp_path)
            results.append(BatchItemResponse(filename=file.filename, result=result))

        except Exception as exc:
            logger.error("Failed to process %s: %s", file.filename, exc)
            results.append(BatchItemResponse(filename=file.filename, error=str(exc)))

        finally:
            if temp_path and os.path.exists(temp_path):
                os.unlink(temp_path)

    return BatchModerateResponse(total=len(files), results=results)


@app.get("/health")
def health_check():
    return {"status": "ok", "models_loaded": bool(_models)}
