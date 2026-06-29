FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/app/src \
    RECO_PORT=8002

WORKDIR /app

COPY requirements.txt ./
RUN pip install --upgrade pip \
    && pip install -r requirements.txt

COPY src ./src
COPY docs ./docs
COPY pytest.ini README.md ./

RUN mkdir -p data/prod_snapshot artifacts

EXPOSE 8002

CMD ["sh", "-c", "uvicorn football_talent_reco.serving.api:app --host 0.0.0.0 --port ${RECO_PORT}"]
