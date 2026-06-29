# AI Services Compose

`docker-compose.ai.yml` runs the API backend, Postgres, Redis, and all discovered
AI modules together for local/staging integration.

## Services

| Service | Port | Purpose |
| --- | --- | --- |
| `api` | `3000` | NestJS API, BullMQ worker, scoring endpoints |
| `postgres` | `5432` container, `5433` host default | API database |
| `redis` | `6379` container, `6380` host default | BullMQ and progress tracking |
| `ai-skills` | `8001` | Skill scoring for pace, passing, shooting, dribbling, physical |
| `ai-recommendation` | `8002` | Scout-player recommendations |
| `ai-moderation` | `8003` | Football video moderation service |

## Before Startup

AI model weights are not committed and are not downloaded during image build.

```bash
cd ai-skills
python download_models.py

cd ../ai-moderation
python download_models.py
```

For recommendations with real data, export CSV snapshots into
`Recommendation-System/data/prod_snapshot` and set:

```env
RECO_DATA_DIR=data/prod_snapshot
```

If omitted, the recommender runs on synthetic sample data.

## Run

```bash
docker compose -f infrastructure/docker-compose.ai.yml config
docker compose -f infrastructure/docker-compose.ai.yml up -d --build
```

The compose file does not run migrations automatically. From the API container:

```bash
docker compose -f infrastructure/docker-compose.ai.yml exec api npm run migration:show
docker compose -f infrastructure/docker-compose.ai.yml exec api npm run migration:run
```

## Backend URLs

Inside compose, the API uses:

```env
AI_SCORING_ENABLED=true
AI_SCORING_QUEUE_ENABLED=true
AI_SKILL_SERVICE_URL=http://ai-skills:8001
AI_RECOMMENDATION_SERVICE_URL=http://ai-recommendation:8002
AI_MODERATION_SERVICE_URL=http://ai-moderation:8003
AI_SERVICE_TIMEOUT_MS=120000
AI_SERVICE_RETRY_ATTEMPTS=3
AI_SCORING_MAX_MEDIA_BYTES=104857600
```

`AI_SERVICE_RETRY_ATTEMPTS` controls BullMQ attempts for AI skill-scoring jobs.
`QUEUE_MAX_RETRIES` remains the default retry count for non-AI queue jobs.
`AI_SCORING_MAX_MEDIA_BYTES` defaults to 100 MiB and is enforced before scoring
jobs are enqueued and again before the worker reads media into memory.

## Smoke Test

1. Confirm health:
   `curl http://localhost:8001/health`,
   `curl http://localhost:8002/health`,
   `curl http://localhost:8003/health`.
2. Start the client against `EXPO_PUBLIC_API_URL=http://localhost:3000/api`.
3. Sign in as a player.
4. Upload a supported skill drill from the profile stats tab.
5. Confirm `/api/ai/skills/score` returns a queued job quickly.
6. Confirm job status reaches `completed`.
7. Confirm notification type `skill_score` is created.
8. Confirm profile `skill_scores` and `ai_score` update.
9. Submit an unsupported skill such as defense and confirm
   `SKILL_NOT_SUPPORTED` and no queued job.

## Notes

- `ai-moderation` is used by backend moderation flows through
  `AI_MODERATION_SERVICE_URL`. The backend calls `POST /moderate-video` with
  JSON `{ "video_url": "..." }`; multipart uploads are only for direct
  `/moderate-video-upload` service testing.
- `ai-recommendation` is backend-integrated through `GET /api/ai/recommendations`.
  The backend hydrates returned player IDs from Postgres and filters unknown,
  inactive, banned, blocked, or muted players before returning results.
- The staging compose keeps AI service URLs configurable but does not add the
  AI service containers; use this file when you want the AI services in the same
  stack.
