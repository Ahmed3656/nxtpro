# Football Talent Discovery - Recommendation System

Implementation-ready recommendation module for a football talent platform, including:

- baseline hybrid recommender (content + popularity)
- GraphSAGE-based GNN recommender
- offline evaluation (Precision@10, Recall@10, NDCG@10)
- FastAPI inference service
- end-to-end tests
- schema-aware loading for ULID-based player/scout data
- four-skill feature set: passing, dribbling, physical, pace

## Project Structure

- `src/football_talent_reco/data.py`: synthetic data generation, schema loading, and temporal split
- `src/football_talent_reco/graph.py`: graph construction for scout-player interactions
- `src/football_talent_reco/models/baseline.py`: baseline recommender
- `src/football_talent_reco/models/gnn.py`: GraphSAGE model and training loop
- `src/football_talent_reco/pipeline/train_and_evaluate.py`: experiment runner
- `src/football_talent_reco/serving/api.py`: serving API
- `tests/test_end_to_end.py`: system tests

## Quick Start

```bash
pip install -r requirements.txt
$env:PYTHONPATH="src"
python -m football_talent_reco.pipeline.train_and_evaluate
pytest -q
```

## Run API

```bash
$env:PYTHONPATH="src"
uvicorn football_talent_reco.serving.api:app --reload
```

Then open:

- `GET /health`
- `GET /recommend/{scout_id}?k=10`
- `GET /api/scouts/{scoutId}/recommendations?k=10`

## Use Real Project Data (No Dummy Data)

Place these files in one folder, for example `data/prod_snapshot/`:

- `player_profiles.csv`
- `scout_profiles.csv`
- `connections.csv`
- `favorites.csv` (optional but recommended)
- `scout_notes.csv` (optional)
- `posts.csv`, `attachments.csv`, `videos.csv`, `video_skill_analysis.csv` (optional if you want to flatten AI skill extraction from video tables)

Minimum required schema for the recommender:

- `player_profiles.csv`: `user_id, full_name, date_of_birth, position, secondary_positions, height_cm, weight_kg, nationality, city, country, bio, profile_picture_url, is_verified, availability_status, club_name, preferred_foot, ai_score, total_posts, total_likes, total_views, is_featured, profile_completeness`
- `scout_profiles.csv`: `user_id, full_name, organization, organization_type, license_number, scouting_positions, years_experience, countries_covered, bio, profile_picture_url, total_notes, verification_status, profile_completeness`
- `connections.csv`: `player_id, scout_id, status, initiated_by, requested_at, responded_at`
- `favorites.csv`: `user_id, favorited_id, favorited_type`
- `scout_notes.csv`: `scout_id, player_id, title, content, is_private`

Supported interaction signals:

- accepted connection -> strong positive
- favorite on player -> shortlist
- scout note on player -> positive engagement
- pending connection -> weak positive/view
- rejected/blocked connection -> negative

Supported skill fields:

- `passing`
- `dribbling`
- `physical` or `pyhsical`
- `pace`

### Train/Evaluate on Real Data

```bash
$env:PYTHONPATH="src"
python -m football_talent_reco.pipeline.train_and_evaluate --data-dir data/prod_snapshot --out artifacts/eval_prod.json
```

### Run API on Real Data

```bash
$env:PYTHONPATH="src"
$env:RECO_DATA_DIR="data/prod_snapshot"
uvicorn football_talent_reco.serving.api:app --host 0.0.0.0 --port 8000
```

Check model source and loaded volumes:

- `GET /metadata`

Recommended export rule:

If your tables stay normalized in PostgreSQL, build a daily export job or materialized view that writes the files above. That keeps training isolated from the live transactional database and makes retraining repeatable.

## Backend Integration (Node.js)

Recommended pattern:

1. Node backend calls Python API endpoint `GET /api/scouts/{scoutId}/recommendations?k=20`.
2. Python returns enriched recommendation cards with `player_id`, `score`, and profile fields.
3. Node applies business filters like blocks, mutes, visibility, and role-based auth.
4. Node returns the final payload to mobile app.

Backend team next steps after you push to GitHub:

1. Pull the repo and run `pytest -q tests/test_schema_integration.py`.
2. Point the backend to the recommender service with `RECO_DATA_DIR` or the deployed API URL.
3. Wire the backend endpoint `/api/scouts/{scoutId}/recommendations?k=20` to the mobile app.
4. Add caching, timeouts, and fallback behavior if the recommender is unavailable.
5. Log request IDs and latency so you can monitor recommendation quality in production.

Example Node call (Axios):

```js
import axios from "axios";

export async function getScoutRecommendations(scoutId, k = 20) {
	const baseUrl = process.env.RECO_SERVICE_URL || "http://127.0.0.1:8000";
	const { data } = await axios.get(`${baseUrl}/api/scouts/${scoutId}/recommendations`, { params: { k } });
	return data.recommendations;
}
```

See also:

- [docs/backend-integration.md](docs/backend-integration.md)
- [docs/production-readiness.md](docs/production-readiness.md)

## Full Schema-Based Test

To validate the complete recommendation flow against the schema-shaped export, run:

```bash
$env:PYTHONPATH="src"
pytest -q tests/test_schema_integration.py
```

This test builds a realistic mini dataset from:

- `player_profiles.csv`
- `scout_profiles.csv`
- `connections.csv`
- `favorites.csv`
- `scout_notes.csv`

Then it checks:

- offline training/evaluation on the schema export
- FastAPI startup with `RECO_DATA_DIR`
- `/health`, `/metadata`, `/recommend/{scout_id}`, and `/api/scouts/{scoutId}/recommendations`

## Notes for Integration

- Replace synthetic generator with your production data loaders.
- Keep temporal split to avoid leakage.
- Export embeddings + ANN index for low-latency retrieval.
- Prefer ULID string keys all the way through the backend, the recommender service, and the mobile client.

## Docker

Build:

```bash
docker build -t nxtpro-ai-recommendation .
```

Run with synthetic sample data:

```bash
docker run --rm -p 8002:8002 nxtpro-ai-recommendation
```

Run with exported CSV snapshots:

```bash
docker run --rm -p 8002:8002 -e RECO_DATA_DIR=/app/data/prod_snapshot -v "%cd%/data:/app/data:ro" nxtpro-ai-recommendation
```

Health:

```bash
curl http://localhost:8002/health
curl http://localhost:8002/metadata
```

Backend connection:

```env
AI_RECOMMENDATION_SERVICE_URL=http://ai-recommendation:8002
```

The NestJS API exposes this service to scouts through `GET /api/ai/recommendations?k=10`.
