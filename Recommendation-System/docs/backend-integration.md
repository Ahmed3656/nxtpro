# Backend Integration Flow

## Recommended Flow
1. Node backend receives a scout recommendation request.
2. Node calls the Python recommender service:
   - `GET /recommend/{scout_id}?k=20`
3. Python returns compact recommendation items:
   - `player_id`
   - `score`
4. Node enriches the response with player profile data from the main database.
5. Node returns the final API payload to the client.

## Mobile App Contract
The mobile app should not call the recommender directly. It should call the backend API, which owns auth, filters, and enrichment.

Suggested backend endpoint:

```http
GET /api/scouts/{scoutId}/recommendations?k=20
```

Suggested response payload for mobile:

```json
{
  "scout_id": "scout_01",
  "generated_at": "2026-06-17T12:00:00Z",
  "recommendations": [
    {
      "player_id": "player_04",
      "score": 0.91,
      "full_name": "Omar Hassan",
      "position": "ST",
      "club_name": "Cairo Eagles",
      "profile_picture_url": "https://cdn.example.com/p4.jpg",
      "ai_score": 88.0,
      "is_verified": true
    }
  ]
}
```

The backend team should also:
- apply blocks, mutes, visibility, and role-based authorization before returning results
- keep the recommender behind a short timeout and cache hot scout requests briefly
- preserve ULID strings end-to-end so the mobile client can deep-link to players without ID translation
- attach telemetry for request latency, cache hit rate, and click-through on returned players

## Example Payload
```json
{
  "scout_id": "scout_01",
  "recommendations": [
    {"player_id": "player_04", "score": 0.91},
    {"player_id": "player_08", "score": 0.88}
  ]
}
```

## Backend Rules
- Never trust the recommender as the source of truth for bans, blocks, or visibility.
- Apply business filters in the backend before returning results.
- Prefer stable ULID strings across services.
- Keep the recommender service stateless from the backend point of view.

## Operational Tips
- Use a timeout on the recommender call.
- Cache frequent scout requests briefly.
- Fall back to a baseline list if the recommender is unavailable.
- Log recommendation request IDs for debugging and audit.
