FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/app \
    AI_SKILLS_PORT=8001

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ffmpeg \
      libgl1 \
      libglib2.0-0 \
      libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --upgrade pip \
    && pip install -r requirements.txt

COPY backend ./backend
COPY skills ./skills
COPY src ./src
COPY download_models.py ./

RUN mkdir -p models backend/data/api_temp/uploads backend/data/api_temp/outputs

EXPOSE 8001

CMD ["sh", "-c", "uvicorn backend.api:app --host 0.0.0.0 --port ${AI_SKILLS_PORT}"]
