import os
import shutil
import time
import uuid
from pathlib import Path

import cv2
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from ultralytics import YOLO

from skills.dribbling.figure8 import run_figure8
from skills.dribbling.slalom import run_slalom
from skills.dribbling import DribblingService
from skills.passing.analyzer import PassScorer, PassSession, TrackerEngine
from skills.pace.service import PaceService
from skills.physical.service import PhysicalService
from skills.shooting.analyzer import ShootingConfig
from skills.shooting.service import ShootingService

PROJECT_ROOT = Path(__file__).resolve().parents[1]
API_TEMP = PROJECT_ROOT / "backend" / "data" / "api_temp"
UPLOAD_DIR = API_TEMP / "uploads"
OUTPUT_DIR = API_TEMP / "outputs"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="AI Skills Analysis API",
    version="1.0.0",
    description="Backend API for pace, physical, passing, dribbling, and shooting analysis.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pace_service = PaceService(str(PROJECT_ROOT / "models" / "football_yolo_tuned.pt"))
physical_service = PhysicalService()
dribbling_service = DribblingService()
slalom_model = YOLO(str(PROJECT_ROOT / "models" / "yolo26_ball_v1.pt"))
passing_model = YOLO(str(PROJECT_ROOT / "models" / "pass_model.pt"))
shooting_service = ShootingService(str(PROJECT_ROOT / "models" / "football_yolo_tuned.pt"))


def _configure_passing_model_device(model: YOLO) -> str:
    if model is None:
        return "cpu"  # Default device if model not loaded yet
    
    preferred_device = "cuda:0"

    if torch.cuda.is_available():
        try:
            model.to(preferred_device)
            return preferred_device
        except Exception:
            pass

    model.to("cpu")
    return "cpu"


passing_model_device = _configure_passing_model_device(passing_model)


def _draw_passing_overlay(frame, players, ball, active_pass, main_id):
    overlay = frame.copy()

    if active_pass:
        pts = active_pass.get("ball_positions", [])
        if len(pts) > 1:
            for i in range(1, len(pts)):
                p1 = (int(pts[i - 1][0]), int(pts[i - 1][1]))
                p2 = (int(pts[i][0]), int(pts[i][1]))
                cv2.line(overlay, p1, p2, (255, 215, 0), 2)

    for p in players:
        x1, y1, x2, y2 = p["bbox"]
        pid = p["id"]

        color = (0, 255, 0)
        label = f"P{pid}"
        if pid == main_id:
            color = (0, 165, 255)
            label = "HERO"

        cv2.rectangle(overlay, (x1, y1), (x2, y2), color, 2)
        cv2.putText(overlay, label, (x1, y1 - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)

    if ball:
        bx1, by1, bx2, by2 = ball["bbox"]
        cx, cy = int((bx1 + bx2) / 2), int((by1 + by2) / 2)
        cv2.circle(overlay, (cx, cy), 6, (0, 0, 255), -1)
        cv2.circle(overlay, (cx, cy), 8, (255, 255, 255), 1)

    cv2.addWeighted(overlay, 0.7, frame, 0.3, 0, frame)
    return frame


def _safe_suffix(filename: str, fallback: str = ".mp4") -> str:
    suffix = Path(filename).suffix.lower()
    if suffix in {".mp4", ".mov", ".avi", ".jpg", ".jpeg", ".png"}:
        return suffix
    return fallback


def _save_upload(upload: UploadFile, default_suffix: str = ".mp4") -> Path:
    suffix = _safe_suffix(upload.filename or "", fallback=default_suffix)
    unique_name = f"in_{int(time.time())}_{uuid.uuid4().hex}{suffix}"
    target_path = UPLOAD_DIR / unique_name

    with target_path.open("wb") as f:
        shutil.copyfileobj(upload.file, f)

    return target_path


def _new_output_path(prefix: str, suffix: str = ".mp4") -> Path:
    file_name = f"{prefix}_{int(time.time())}_{uuid.uuid4().hex}{suffix}"
    return OUTPUT_DIR / file_name


def _file_result(path: Path) -> dict:
    return {
        "output_file": path.name,
        "download_url": f"/api/files/{path.name}",
    }


def _frequency_from_result(result: dict) -> float:
    if "hz" in result:
        return float(result["hz"])
    if "frequency" in result:
        return float(result["frequency"])
    return 0.0


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/files/{filename}")
def download_output(filename: str):
    file_path = OUTPUT_DIR / filename
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path=str(file_path), filename=filename, media_type="video/mp4")


@app.post("/api/pace/analyze")
def analyze_pace(
    video: UploadFile = File(...),
    user_height_cm: int = Form(...),
):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("pace")

    try:
        result = pace_service.process_content(str(input_path), user_height_cm, str(output_path))
        if result is None:
            raise HTTPException(status_code=422, detail="No player detected (ID 1 missing)")

        stats = result.get("stats", {})

        return {
            "average_speed_kmh": round(float(stats.get("avg_speed_kmh", 0.0)), 2),
            "total_distance_covered": round(float(stats.get("total_distance_m", 0.0)), 2),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/physical/high-knees")
def analyze_high_knees(video: UploadFile = File(...)):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("high_knees")

    try:
        result = physical_service.process_high_knees(str(input_path), str(output_path))
        return {
            "reps": int(result.get("reps", 0)),
            "frequency": _frequency_from_result(result),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/physical/jump")
def analyze_jump(
    video: UploadFile = File(...),
    user_height_cm: int = Form(...),
):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("jump")

    try:
        result = physical_service.process_jump(
            str(input_path),
            str(output_path),
            user_height_cm=user_height_cm,
        )
        jump_height = float(result.get("height_cm", 0.0))
        return {
            "time_in_air": float(result.get("flight_time", 0.0)),
            "jump_height": round(jump_height, 2),
            "total_height": round(float(user_height_cm) + jump_height, 2),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/physical/agility")
def analyze_agility(video: UploadFile = File(...)):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("agility")

    try:
        result = physical_service.process_agility(str(input_path), str(output_path))
        return {
            "reps": int(result.get("reps", 0)),
            "frequency": _frequency_from_result(result),
            "duration": float(result.get("duration", 0.0)),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/physical/burpees")
def analyze_burpees(video: UploadFile = File(...)):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("burpees")

    try:
        result = physical_service.process_burpees(str(input_path), str(output_path))
        return {
            "reps": int(result.get("reps", 0)),
            "frequency": _frequency_from_result(result),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/physical/archetype")
def analyze_archetype(
    image: UploadFile = File(...),
    height_cm: int = Form(...),
):
    input_path = _save_upload(image, default_suffix=".jpg")

    try:
        result = physical_service.process_archetype(str(input_path), height_cm)
        if result is None:
            raise HTTPException(status_code=422, detail="Could not detect person or skeleton")

        final_class = result.get("title")
        if not final_class:
            h_class = result.get("h_class", "")
            w_class = result.get("w_class", "")
            final_class = f"{h_class} {w_class}".strip()

        return {
            "final_class": final_class,
            "average_width": round(float(result.get("width", 0.0)), 2),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/dribbling/slalom")
def analyze_slalom(video: UploadFile = File(...)):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("slalom")

    try:
        _, metrics = run_slalom(
            str(input_path),
            str(output_path),
            model=slalom_model,
        )
        passes, _, cones_per_second = metrics

        return {
            "count": int(passes),
            "frequency": float(cones_per_second),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/dribbling/figure8")
def analyze_figure8(video: UploadFile = File(...)):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("figure8")

    try:
        _, metrics = run_figure8(str(input_path), str(output_path))
        figure8_count, _, cycles_per_second = metrics

        return {
            "count": int(figure8_count),
            "frequency": float(cycles_per_second),
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/passing/analyze")
def analyze_passing(video: UploadFile = File(...)):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("passing")

    cap = None
    out = None
    try:
        tracker = TrackerEngine(passing_model, device=passing_model_device)
        session = PassSession()

        cap = cv2.VideoCapture(str(input_path))
        if not cap.isOpened():
            raise HTTPException(status_code=422, detail="Could not open input video")

        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = int(cap.get(cv2.CAP_PROP_FPS))
        if fps <= 0:
            fps = 30

        out = cv2.VideoWriter(str(output_path), cv2.VideoWriter_fourcc(*"avc1"), fps, (width, height))
        if not out.isOpened():
            out = cv2.VideoWriter(str(output_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height))

        frame_idx = 0
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            frame_idx += 1
            frame_result = tracker.process_frame(frame)
            session_state = session.update(frame_idx, frame_result["players"], frame_result["ball"])

            frame = _draw_passing_overlay(
                frame,
                frame_result["players"],
                frame_result["ball"],
                session_state["active_pass"],
                session_state["main_player_id"],
            )
            out.write(frame)

        pass_metrics = []
        for pass_event in session.completed_passes:
            metrics = PassScorer.extract_pass_features(pass_event)
            if metrics is not None:
                pass_metrics.append(metrics)

        if not pass_metrics:
            return {
                "completed_passes": 0,
                "average_score": 0.0,
            }

        avg_score = sum(m["score"] for m in pass_metrics) / len(pass_metrics)

        return {
            "completed_passes": len(pass_metrics),
            "average_score": round(avg_score, 2),
        }
    finally:
        if cap is not None:
            cap.release()
        if out is not None:
            out.release()
        if input_path.exists():
            input_path.unlink(missing_ok=True)


@app.post("/api/shooting/analyze")
def analyze_shooting(
    video: UploadFile = File(...),
    ball_class_id: int = Form(0),
    goal_class_id: int = Form(2),
):
    input_path = _save_upload(video, default_suffix=".mp4")
    output_path = _new_output_path("shooting")

    try:
        cfg = ShootingConfig(
            ball_class_id=int(ball_class_id),
            goal_class_id=int(goal_class_id),
        )
        result = shooting_service.process_content(str(input_path), str(output_path), config=cfg)
        file_info = _file_result(output_path)

        return {
            "shot_detected": bool(result.get("shot_detected", False)),
            "outcome": result.get("outcome", "unknown"),
            "target_zone": result.get("target_zone", "unknown"),
            "quality_score": int(result.get("quality_score", 0)),
            "peak_ball_speed_px_s": float(result.get("peak_ball_speed_px_s", 0.0)),
            "avg_ball_speed_px_s": float(result.get("avg_ball_speed_px_s", 0.0)),
            "tracking_confidence": float(result.get("tracking_confidence", 0.0)),
            "goal_detected_ratio": float(result.get("goal_detected_ratio", 0.0)),
            "trajectory_quality": result.get("trajectory_quality", "unknown"),
            "impact_point": result.get("impact_point"),
            "diagnostics": result.get("diagnostics", {}),
            **file_info,
        }
    finally:
        if input_path.exists():
            input_path.unlink(missing_ok=True)


# ----------------------------------------------------------------
#  BATCH PHYSICAL ASSESSMENT  (all 5 tests → combined score)
# ----------------------------------------------------------------
@app.post("/api/physical/batch")
def analyze_physical_batch(
    archetype_image: UploadFile = File(...),
    high_knees_video: UploadFile = File(...),
    jump_video: UploadFile = File(...),
    agility_video: UploadFile = File(...),
    burpees_video: UploadFile = File(...),
    height_cm: int = Form(...),
):
    saved_paths = []
    try:
        arch_path = _save_upload(archetype_image, default_suffix=".jpg")
        saved_paths.append(arch_path)
        hk_path = _save_upload(high_knees_video, default_suffix=".mp4")
        saved_paths.append(hk_path)
        jump_path = _save_upload(jump_video, default_suffix=".mp4")
        saved_paths.append(jump_path)
        agil_path = _save_upload(agility_video, default_suffix=".mp4")
        saved_paths.append(agil_path)
        burp_path = _save_upload(burpees_video, default_suffix=".mp4")
        saved_paths.append(burp_path)

        output_dir = str(OUTPUT_DIR / f"batch_{int(time.time())}_{uuid.uuid4().hex}")

        inputs = {
            "arch": str(arch_path),
            "hk": str(hk_path),
            "jump": str(jump_path),
            "agil": str(agil_path),
            "burp": str(burp_path),
        }

        result = physical_service.process_batch(inputs, height_cm, output_dir=output_dir)

        return {
            "final_score": result.get("final_score"),
            "arch_score": result.get("arch_score"),
            "archetype": {
                "h_class": result.get("arch", {}).get("h_class"),
                "w_class": result.get("arch", {}).get("w_class"),
                "title": result.get("arch", {}).get("title"),
                "desc": result.get("arch", {}).get("desc"),
                "width": result.get("arch", {}).get("width"),
            },
            "high_knees": {
                "hz": result.get("hk", {}).get("hz"),
                "reps": result.get("hk", {}).get("reps"),
            },
            "jump": {
                "height_cm": result.get("jump", {}).get("height_cm"),
                "flight_time": result.get("jump", {}).get("flight_time"),
                "total_reach": result.get("jump", {}).get("total_reach"),
            },
            "agility": {
                "hz": result.get("agil", {}).get("hz"),
                "reps": result.get("agil", {}).get("reps"),
            },
            "burpees": {
                "hz": result.get("burp", {}).get("hz"),
                "reps": result.get("burp", {}).get("reps"),
            },
        }
    finally:
        for p in saved_paths:
            if p.exists():
                p.unlink(missing_ok=True)


# ----------------------------------------------------------------
#  BATCH DRIBBLING ASSESSMENT  (slalom + figure8 → FIFA score)
# ----------------------------------------------------------------
@app.post("/api/dribbling/batch")
def analyze_dribbling_batch(
    slalom_video: UploadFile = File(...),
    figure8_video: UploadFile = File(...),
):
    """
    Complete dribbling assessment with FIFA-style scoring (0-99).
    
    Processes both slalom and figure-8 exercises and returns:
    - dribbling_score: FIFA-style score (0-99)
    - score_breakdown: Detailed component scores (speed, accuracy, agility)
    - slalom metrics: passes, direction_changes, cones_per_second
    - figure8 metrics: figure8_count, crossings, cycles_per_second
    """
    saved_paths = []
    try:
        slalom_path = _save_upload(slalom_video, default_suffix=".mp4")
        saved_paths.append(slalom_path)
        figure8_path = _save_upload(figure8_video, default_suffix=".mp4")
        saved_paths.append(figure8_path)

        output_dir = str(OUTPUT_DIR / f"dribbling_{int(time.time())}_{uuid.uuid4().hex}")

        inputs = {
            "slalom": str(slalom_path),
            "figure8": str(figure8_path),
        }

        result = dribbling_service.process_batch(inputs, output_dir=output_dir)

        # Extract metrics safely and normalize legacy tuple outputs.
        slalom_metrics = result.get("slalom", {}).get("metrics", {})
        if isinstance(slalom_metrics, tuple) and len(slalom_metrics) >= 3:
            slalom_metrics = {
                "passes": slalom_metrics[0],
                "direction_changes": slalom_metrics[1],
                "cones_per_second": slalom_metrics[2],
            }
        elif not isinstance(slalom_metrics, dict):
            slalom_metrics = {}

        figure8_metrics = result.get("figure8", {}).get("metrics", {})
        if isinstance(figure8_metrics, tuple) and len(figure8_metrics) >= 3:
            figure8_metrics = {
                "count": figure8_metrics[0],
                "crossings": figure8_metrics[1],
                "cycles_per_second": figure8_metrics[2],
            }
        elif not isinstance(figure8_metrics, dict):
            figure8_metrics = {}

        score_breakdown = result.get("score_breakdown", {})

        return {
            "dribbling_score": result.get("dribbling_score", 0),
            "score_breakdown": {
                "speed_score": score_breakdown.get("speed_score", 0),
                "accuracy_score": score_breakdown.get("accuracy_score", 0),
                "agility_score": score_breakdown.get("agility_score", 0),
            },
            "slalom": {
                "passes": slalom_metrics.get("passes", 0),
                "direction_changes": slalom_metrics.get("direction_changes", 0),
                "cones_per_second": slalom_metrics.get("cones_per_second", 0.0),
            },
            "figure8": {
                "figure8_count": figure8_metrics.get("count", 0),
                "crossings": figure8_metrics.get("crossings", 0),
                "cycles_per_second": figure8_metrics.get("cycles_per_second", 0.0),
            },
        }
    finally:
        for p in saved_paths:
            if p.exists():
                p.unlink(missing_ok=True)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.api:app", host="0.0.0.0", port=8000, reload=False)
