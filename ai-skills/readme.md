# AI-Skills Analysis Platform

AI-Skills is a computer-vision football analysis project that combines YOLO, MediaPipe, and physics-based post-processing.

It currently supports:
- Pace (speed, acceleration, pace score)
- Physical (jump, high knees, agility, burpees, archetype)
- Passing (pass quality and direction analysis)
- Shooting (shot outcome, target zone, and quality score)
- Dribbling (slalom, figure-8)
- FastAPI backend endpoints for integration

## Project Layout

```text
ai-skills/
├── backend/                # FastAPI endpoints
├── debugging/              # Streamlit apps for module-by-module testing
│   ├── check_opencv.py
│   ├── pace/
│   ├── physical/
│   ├── passing/
│   ├── shooting/
│   └── dribbling/
├── models/                 # Downloaded model weights
├── notebooks/              # Training and experimentation notebooks
├── skills/                 # Skill-specific logic
│   ├── pace/
│   ├── physical/
│   ├── passing/
│   ├── shooting/
│   └── dribbling/
├── src/                    # Shared tracking/physics/utils modules
├── download_models.py
└── requirements.txt
```

## Python Version

Use Python 3.11.x (recommended: 3.11.9).

MediaPipe and pinned dependency versions are tuned for Python 3.11.

## Setup

```bash
# Windows
py -3.11 -m venv .venv
.venv\Scripts\activate

# Upgrade pip
python -m pip install --upgrade pip

# Install dependencies
pip install -r requirements.txt
```

## OpenCV Safety Note

Use only `opencv-python`.

Do not install `opencv-contrib-python` or `opencv-python-headless` in the same environment because this may cause runtime conflicts (including broken `cv2.imshow` behavior and video metadata issues).

If your environment is already polluted:

```bash
pip uninstall opencv-python opencv-python-headless opencv-contrib-python -y
pip install opencv-python==4.9.0.80
```

Validate installation:

```bash
python debugging/check_opencv.py
```

## Model Download

Download all required model weights into `models/`:

```bash
python download_models.py
```

Note:
- The downloader includes all models used across pace, physical, passing, and dribbling modules.
- Any model with a placeholder Google Drive ID is skipped until the ID is added.

## Run Debug Apps

Always run Streamlit with `python -m streamlit`.

### Pace

```bash
python -m streamlit run debugging/pace/app_speed.py
```

### Physical

```bash
python -m streamlit run debugging/physical/app_physical.py
```

### Passing

```bash
python -m streamlit run debugging/passing/app_pass.py
```

### Shooting

```bash
python -m streamlit run debugging/shooting/app_shooting.py
```

### Dribbling

```bash
python -m streamlit run debugging/dribbling/app_dribbling.py
```

## Run API Server

```bash
uvicorn backend.api:app --host 0.0.0.0 --port 8000
```

Open API docs:
- `http://localhost:8000/docs`

## Main API Endpoints

- `GET /health`
- `POST /api/pace/analyze`
- `POST /api/passing/analyze`
- `POST /api/shooting/analyze`
- `POST /api/physical/high-knees`
- `POST /api/physical/jump`
- `POST /api/physical/agility`
- `POST /api/physical/burpees`
- `POST /api/physical/archetype`
- `POST /api/physical/batch`
- `POST /api/dribbling/slalom`
- `POST /api/dribbling/figure8`
- `POST /api/dribbling/batch`

### Height Inputs

- Height is required for these endpoints:
	- `POST /api/pace/analyze` (`user_height_cm`)
	- `POST /api/physical/jump` (`user_height_cm`)
	- `POST /api/physical/archetype` (`height_cm`)
	- `POST /api/physical/batch` (`height_cm`)

## Notes on Tracking and Physics

- `src/tracking.py` keeps the robust multi-pass hero tracking flow from main branch.
- CUDA device selection is preserved for YOLO tracking when available.
- `src/physics.py` keeps the newer stable speed/acceleration computation path used by pace analysis.

## Troubleshooting

- If no player is detected in pace: verify lighting, full-body visibility, and model files in `models/`.
- If CUDA is not used: verify GPU drivers, CUDA-enabled PyTorch wheel, and `torch.cuda.is_available()`.
- If model download fails for one model: update that model's Drive ID in `download_models.py`.

## Docker

Build:

```bash
docker build -t nxtpro-ai-skills .
```

Run after model files exist in `models/`:

```bash
docker run --rm -p 8001:8001 -v "%cd%/models:/app/models:ro" nxtpro-ai-skills
```

Health:

```bash
curl http://localhost:8001/health
```

Backend connection:

```env
AI_SCORING_ENABLED=true
AI_SKILL_SERVICE_URL=http://ai-skills:8001
AI_SERVICE_TIMEOUT_MS=120000
```

The service does not expose a generic `/score`; the NestJS backend adapts the
module-specific endpoints listed above.
