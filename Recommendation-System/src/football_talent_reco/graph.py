from dataclasses import dataclass
from typing import Dict, List, Tuple
import numpy as np
import pandas as pd

from football_talent_reco.data import SKILL_NAMES


@dataclass
class GraphData:
    node_features: np.ndarray
    edge_index: np.ndarray
    edge_weight: np.ndarray
    num_scouts: int
    num_players: int
    scout_to_node: Dict[str, int]
    player_to_node: Dict[str, int]
    node_to_scout: Dict[int, str]
    node_to_player: Dict[int, str]


def _player_feature_matrix(players: pd.DataFrame) -> np.ndarray:
    numeric_cols = [
        "age",
        "height_cm",
        "weight_kg",
        "ai_score",
        "profile_completeness",
        "total_posts",
        "total_likes",
        "total_views",
        "is_verified",
        "is_featured",
        "position_id",
        "city_id",
        "country_id",
        "availability_id",
        "club_id",
        "secondary_positions_count",
    ]
    feature_parts: List[np.ndarray] = []

    for col in numeric_cols:
        if col in players.columns:
            values = pd.to_numeric(players[col], errors="coerce").fillna(0).to_numpy(dtype=np.float32).reshape(-1, 1)
            if col in {"age", "height_cm", "weight_kg"}:
                values = values / 200.0
            elif col in {"total_posts", "total_likes", "total_views"}:
                values = values / 5000.0
            elif col in {"ai_score", "profile_completeness"}:
                values = values / 100.0
            elif col in {"is_verified", "is_featured"}:
                values = values / 1.0
            else:
                max_value = float(values.max()) if values.size else 1.0
                values = values / max(max_value, 1.0)
            feature_parts.append(values)

    for col in ["position", "city", "country", "availability_status", "club_name", "preferred_foot"]:
        if col in players.columns:
            codes = pd.factorize(players[col].fillna("").astype(str))[0].astype(np.float32).reshape(-1, 1)
            max_code = float(codes.max()) if codes.size else 1.0
            feature_parts.append(codes / max(max_code, 1.0))

    for skill in SKILL_NAMES:
        if skill in players.columns:
            values = pd.to_numeric(players[skill], errors="coerce").fillna(0).to_numpy(dtype=np.float32).reshape(-1, 1)
            feature_parts.append(values)

    if not feature_parts:
        return np.zeros((len(players), 1), dtype=np.float32)
    return np.hstack(feature_parts).astype(np.float32)


def _scout_feature_matrix(scouts: pd.DataFrame, target_dim: int) -> np.ndarray:
    numeric_cols = [
        "years_experience",
        "profile_completeness",
        "total_notes",
        "organization_type_id",
        "verification_status_id",
        "city_id",
        "country_id",
        "scouting_positions_count",
        "countries_covered_count",
    ]
    feature_parts: List[np.ndarray] = []

    for col in numeric_cols:
        if col in scouts.columns:
            values = pd.to_numeric(scouts[col], errors="coerce").fillna(0).to_numpy(dtype=np.float32).reshape(-1, 1)
            if col in {"years_experience", "scouting_positions_count", "countries_covered_count", "total_notes"}:
                values = values / 50.0
            elif col == "profile_completeness":
                values = values / 100.0
            else:
                max_value = float(values.max()) if values.size else 1.0
                values = values / max(max_value, 1.0)
            feature_parts.append(values)

    for col in ["organization", "organization_type", "verification_status"]:
        if col in scouts.columns:
            codes = pd.factorize(scouts[col].fillna("").astype(str))[0].astype(np.float32).reshape(-1, 1)
            max_code = float(codes.max()) if codes.size else 1.0
            feature_parts.append(codes / max(max_code, 1.0))

    if not feature_parts:
        x = np.zeros((len(scouts), 1), dtype=np.float32)
    else:
        x = np.hstack(feature_parts).astype(np.float32)

    if x.shape[1] < target_dim:
        pad = np.zeros((x.shape[0], target_dim - x.shape[1]), dtype=np.float32)
        x = np.hstack([x, pad])
    elif x.shape[1] > target_dim:
        x = x[:, :target_dim]
    return x


def build_graph(players: pd.DataFrame, scouts: pd.DataFrame, interactions: pd.DataFrame) -> GraphData:
    player_ids = players["player_id"].astype(str).tolist()
    scout_ids = scouts["scout_id"].astype(str).tolist()

    num_scouts = len(scout_ids)
    num_players = len(player_ids)

    scout_to_node = {sid: i for i, sid in enumerate(scout_ids)}
    player_to_node = {pid: num_scouts + i for i, pid in enumerate(player_ids)}

    node_to_scout = {v: k for k, v in scout_to_node.items()}
    node_to_player = {v: k for k, v in player_to_node.items()}

    player_x = _player_feature_matrix(players)
    scout_x = _scout_feature_matrix(scouts, player_x.shape[1])
    node_features = np.vstack([scout_x, player_x]).astype(np.float32)

    src: List[int] = []
    dst: List[int] = []
    ew: List[float] = []

    for _, row in interactions.iterrows():
        sid = str(row["scout_id"])
        pid = str(row["player_id"])
        if sid not in scout_to_node or pid not in player_to_node:
            continue
        s_node = scout_to_node[sid]
        p_node = player_to_node[pid]
        w = float(row.get("weight", 0.2))
        src.extend([s_node, p_node])
        dst.extend([p_node, s_node])
        ew.extend([w, w])

    edge_index = np.vstack([np.array(src, dtype=np.int64), np.array(dst, dtype=np.int64)])
    edge_weight = np.array(ew, dtype=np.float32)

    return GraphData(
        node_features=node_features,
        edge_index=edge_index,
        edge_weight=edge_weight,
        num_scouts=num_scouts,
        num_players=num_players,
        scout_to_node=scout_to_node,
        player_to_node=player_to_node,
        node_to_scout=node_to_scout,
        node_to_player=node_to_player,
    )


def build_ground_truth(test_interactions: pd.DataFrame) -> Dict[int, set]:
    truth: Dict[str, set] = {}
    positive_events = {"like", "shortlist", "contact"}
    for _, row in test_interactions.iterrows():
        if str(row["event_type"]) not in positive_events:
            continue
        sid = str(row["scout_id"])
        pid = str(row["player_id"])
        truth.setdefault(sid, set()).add(pid)
    return truth
