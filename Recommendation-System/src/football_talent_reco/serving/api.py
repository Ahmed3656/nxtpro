from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Dict, List
import os

from fastapi import FastAPI
from pydantic import BaseModel

from football_talent_reco.data import generate_synthetic_dataset, load_dataset_from_csv_dir, temporal_train_test_split
from football_talent_reco.graph import build_graph
from football_talent_reco.models.gnn import train_gnn


app = FastAPI(title="Football Talent GNN Recommendation API", version="1.0.0")


class RecommendationItem(BaseModel):
    player_id: str
    score: float


class RecommendationResponse(BaseModel):
    scout_id: str
    recommendations: List[RecommendationItem]


class EnrichedRecommendationItem(BaseModel):
    player_id: str
    score: float
    full_name: str
    position: str | None = None
    club_name: str | None = None
    profile_picture_url: str | None = None
    ai_score: float | None = None
    is_verified: bool | None = None


class EnrichedRecommendationResponse(BaseModel):
    scout_id: str
    generated_at: str
    data_source: str
    recommendations: List[EnrichedRecommendationItem]


_state: Dict[str, object] = {}


class MetadataResponse(BaseModel):
    data_source: str
    num_players: int
    num_scouts: int
    num_interactions_train: int
    epochs: int
    hard_negative_ratio: float


def _load_model_state() -> None:
    data_dir = os.getenv("RECO_DATA_DIR", "").strip()
    epochs = int(os.getenv("RECO_TRAIN_EPOCHS", "10"))
    hard_negative_ratio = float(os.getenv("RECO_HARD_NEGATIVE_RATIO", "0.4"))
    if data_dir:
        bundle = load_dataset_from_csv_dir(data_dir)
        _state["data_source"] = data_dir
    else:
        bundle = generate_synthetic_dataset(seed=7)
        _state["data_source"] = "synthetic"

    _state["players"] = bundle.players.copy()
    _state["scouts"] = bundle.scouts.copy()

    train_interactions, _ = temporal_train_test_split(bundle.interactions)
    graph = build_graph(bundle.players, bundle.scouts, train_interactions)
    gnn_model = train_gnn(
        graph_data=graph,
        interactions_train=train_interactions,
        players=bundle.players,
        scouts=bundle.scouts,
        epochs=epochs,
        hard_negative_ratio=hard_negative_ratio,
        seed=7,
    )
    _state["model"] = gnn_model
    _state["num_players"] = int(len(bundle.players))
    _state["num_scouts"] = int(len(bundle.scouts))
    _state["num_interactions_train"] = int(len(train_interactions))
    _state["epochs"] = epochs
    _state["hard_negative_ratio"] = hard_negative_ratio


def _clean_text(value: object) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text or text.lower() == "nan":
        return None
    return text


def _clean_float(value: object) -> float | None:
    try:
        if value is None:
            return None
        numeric = float(value)
    except (TypeError, ValueError):
        return None
    if numeric != numeric:
        return None
    return numeric


def _clean_bool(value: object) -> bool | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        if value != value:
            return None
        return bool(int(value))
    text = str(value).strip().lower()
    if not text or text == "nan":
        return None
    if text in {"true", "1", "yes", "y"}:
        return True
    if text in {"false", "0", "no", "n"}:
        return False
    return None


@asynccontextmanager
async def lifespan(app: FastAPI):
    _load_model_state()
    yield


app = FastAPI(title="Football Talent GNN Recommendation API", version="1.0.0", lifespan=lifespan)


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/metadata", response_model=MetadataResponse)
def metadata() -> MetadataResponse:
    return MetadataResponse(
        data_source=str(_state.get("data_source", "unknown")),
        num_players=int(_state.get("num_players", 0)),
        num_scouts=int(_state.get("num_scouts", 0)),
        num_interactions_train=int(_state.get("num_interactions_train", 0)),
        epochs=int(_state.get("epochs", 0)),
        hard_negative_ratio=float(_state.get("hard_negative_ratio", 0.0)),
    )


@app.get("/recommend/{scout_id}", response_model=RecommendationResponse)
def recommend(scout_id: str, k: int = 10) -> RecommendationResponse:
    model = _state["model"]
    recs = model.recommend(scout_id=scout_id, k=k)
    return RecommendationResponse(
        scout_id=scout_id,
        recommendations=[RecommendationItem(player_id=pid, score=score) for pid, score in recs],
    )


def _build_player_lookup() -> Dict[str, Dict[str, object]]:
    players = _state.get("players")
    if players is None:
        return {}

    lookup: Dict[str, Dict[str, object]] = {}
    for _, row in players.iterrows():
        player_id = str(row.get("player_id", ""))
        if not player_id:
            continue
        lookup[player_id] = {
            "full_name": _clean_text(row.get("full_name")),
            "position": _clean_text(row.get("position")),
            "club_name": _clean_text(row.get("club_name")),
            "profile_picture_url": _clean_text(row.get("profile_picture_url")),
            "ai_score": _clean_float(row.get("ai_score")),
            "is_verified": _clean_bool(row.get("is_verified")),
        }
    return lookup


@app.get("/api/scouts/{scout_id}/recommendations", response_model=EnrichedRecommendationResponse)
def enriched_recommendations(scout_id: str, k: int = 10) -> EnrichedRecommendationResponse:
    model = _state["model"]
    player_lookup = _build_player_lookup()
    recs = model.recommend(scout_id=scout_id, k=k)
    return EnrichedRecommendationResponse(
        scout_id=scout_id,
        generated_at=datetime.now(timezone.utc).isoformat(),
        data_source=str(_state.get("data_source", "unknown")),
        recommendations=[
            EnrichedRecommendationItem(
                player_id=pid,
                score=score,
                full_name=str(player_lookup.get(pid, {}).get("full_name") or ""),
                position=player_lookup.get(pid, {}).get("position"),
                club_name=player_lookup.get(pid, {}).get("club_name"),
                profile_picture_url=player_lookup.get(pid, {}).get("profile_picture_url"),
                ai_score=player_lookup.get(pid, {}).get("ai_score"),
                is_verified=player_lookup.get(pid, {}).get("is_verified"),
            )
            for pid, score in recs
        ],
    )
