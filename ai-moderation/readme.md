# Football AI: Content Moderation Service

The "Gatekeeper" service for the Football AI Platform. This microservice analyzes uploaded video content to ensure it is relevant to football and classifies the quality of the footage (Professional vs. Non-Professional) before further processing.

## Architecture
This service operates as a worker node consuming jobs from a Redis queue.
* **Input:** Raw video files (MP4/MOV).
* **Logic:**
    1.  **YOLOv11 Object Detection:** Scans for "football bias" (ball, goal, players, green field). If objects are missing, it rejects the video immediately.
    2.  **X-CLIP Classification:** A fine-tuned X-CLIP model analyzes the video content to classify it as `Professional`, `Non-Professional`, or `Irrelevant`.
* **Output:** Status update (Approved/Rejected) sent back to the core backend.

## Project Structure
```
football-ai-moderation/
├── debugging/           # Local Streamlit Dashboard for visual testing
├── models/              # AI Model weights (Downloaded via script)
├── notebooks/           # Jupyter notebooks for X-CLIP training
├── src/
│   ├── main.py          # FastAPI application & /moderate-video endpoint
│   ├── schemas.py       # Pydantic request/response models
│   └── football_processor.py  # Core YOLO + X-CLIP processing logic
├── .env.example         # Environment variable defaults
├── download_models.py   # Script to fetch weights from Drive
└── requirements.txt     # Python dependencies
```

## Setup & Installation

### 1. Prerequisites
* Python 3.8+
* Redis (if running the queue consumer)
* **Git LFS** is NOT required (we use a custom download script).

### 2. Installation
# Clone the repository
git clone https://github.com/Nxt-Pro/ai-moderation
cd football-ai-moderation

# Install dependencies
pip install -r requirements.txt

### 3. Download Model Weights
The AI models (YOLOv11 and X-CLIP) are too large for GitHub. Download them automatically:
python download_models.py

*This will fetch the `.pt` files and place them into the `models/` directory.*

## Datasets & Training Data
The annotated datasets used for training and fine-tuning the X-CLIP and YOLO models are hosted externally due to their size.
* **Access Datasets:** [Google Drive Link](https://drive.google.com/drive/folders/1Du8Jm_I3YmN-KIQGxRDh93Qf7GFeKAPZ?usp=sharing)
* *Note:* You only need these if you plan to retrain the models. You do not need them to run the inference.

## Local Debugging (Streamlit)
To visually test the models on your local machine without running the full backend infrastructure, use the provided Streamlit dashboard.

1.  **Run the App:**
    streamlit run debugging/app_moderation.py

2.  **Features:**
    * Upload single or multiple videos.
    * Adjust thresholds (Ball confidence, Field Green %, etc.).
    * View frame-by-frame debug analysis.
    * See the final "Verdict" (Professional/Non-Professional/Irrelevant).

## Production Usage

### REST API (FastAPI)
Start the moderation API server:

```bash
uvicorn src.main:app --host 0.0.0.0 --port 8000
```

#### `POST /moderate-video`
Analyse a video and return a moderation verdict.

**Request:** JSON body. This is the endpoint used by the NxtPro backend through
`AI_MODERATION_SERVICE_URL`.
```jsonc
{
  "video_url": "https://storage.example.com/videos/clip.mp4"
}
```

For direct multipart service testing, use `POST /moderate-video-upload` with a
form-data field named `file`. The backend does not use multipart for
`/moderate-video`.

**Response:**
```jsonc
{
  "verdict": "approved",          // "approved" | "flagged" | "rejected"
  "confidence": 0.92,
  "is_football_related": true,
  "inappropriate_content": false,
  "flags": [],
  "details": {
    "violence": 0.0,
    "adult": 0.0,
    "offensive": 0.0,
    "spam": 0.04
  },
  "professional_status": "professional"  // "professional" | "non-professional" | "irrelevant"
}
```

| Verdict | Meaning |
|---------|---------|
| `approved` | Football-related, low irrelevant confidence. Proceed to skill analysis. |
| `flagged` | Football-related, but high irrelevant confidence. May need manual review. |
| `rejected` | Not football-related or failed object detection. Blocked. |

#### `GET /health`
Returns `{"status": "ok", "models_loaded": true}`.

#### Environment Variables
All thresholds are configurable via a `.env` file (see `.env.example`):

| Variable | Default | Description |
|----------|---------|-------------|
| `YOLO_BALL_THRESHOLD` | `0.4` | Min ball detection rate |
| `YOLO_GOAL_THRESHOLD` | `0.4` | Min goal detection rate |
| `YOLO_PLAYER_THRESHOLD` | `0.5` | Min player detection rate |
| `YOLO_GREEN_THRESHOLD` | `0.6` | Min field green percentage |
| `BIAS_STRENGTH` | `0.3` | YOLO bias applied to XCLIP scores |
| `FLAGGED_IRRELEVANT_THRESHOLD` | `0.3` | Irrelevant score above which a football video is flagged |
| `VIDEO_DOWNLOAD_TIMEOUT` | `120` | Max seconds to download a video |

### Queue Worker (Redis)
To start the service as a background worker that listens to the message queue:

```bash
python -m src.mq_consumer
```

*Ensure your `.env` file contains the correct `REDIS_URL`.*

## Docker

Build:

```bash
docker build -t nxtpro-ai-moderation .
```

Run after model files exist in `models/`:

```bash
docker run --rm -p 8003:8003 -v "%cd%/models:/app/models:ro" nxtpro-ai-moderation
```

Health:

```bash
curl http://localhost:8003/health
```

Backend connection:

```env
AI_MODERATION_SERVICE_URL=http://ai-moderation:8003
```

This module is containerized and available to the backend. Skill scoring uses
`ai-skills`; moderation remains the gatekeeper for video moderation flows.
