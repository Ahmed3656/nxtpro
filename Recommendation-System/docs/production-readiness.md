# Production Readiness Checklist

Use this before shipping the recommender behind the backend.

## Model / Data
- Validate on real historical data, not only synthetic schema exports.
- Track Precision@10, Recall@10, NDCG@10, and the non-metric correctness report.
- Re-run the benchmark after any model or feature change.
- Monitor drift in player profiles, scout behavior, and interaction volume.

## API / Serving
- Keep the FastAPI service behind a stable internal endpoint.
- Health-check `/health` and load-check `/metadata` before exposing traffic.
- Make sure `RECO_DATA_DIR` points to the latest export snapshot.
- Confirm model startup time is acceptable for deployment.

## Backend Integration
- Call `GET /recommend/{scout_id}?k=20` from the Node backend.
- Enrich returned player IDs from the main database.
- Cache results briefly if the same scout repeats requests.
- Block or filter players that are rejected, blocked, or otherwise excluded by business rules.

## Operational Safety
- Add request logging and error tracking.
- Add latency monitoring for recommendation requests.
- Add a rollback path to the previous model or artifact snapshot.
- Test behavior under low-data and cold-start scenarios.

## Go / No-Go Rule
- Go for staging if offline metrics and correctness reports are stable across runs.
- Go for production only after real-traffic A/B validation confirms the offline gains.
