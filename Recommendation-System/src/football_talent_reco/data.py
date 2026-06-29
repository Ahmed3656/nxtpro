from dataclasses import dataclass
import ast
import json
from pathlib import Path
from typing import Dict, List, Tuple
import numpy as np
import pandas as pd


SKILL_NAMES = ["passing", "dribbling", "physical", "pace"]
SKILL_ALIASES = {"pyhsical": "physical"}
EVENT_WEIGHTS = {
    "view": 0.2,
    "like": 0.5,
    "shortlist": 0.8,
    "contact": 1.0,
    "reject": 0.0,
}


@dataclass
class DatasetBundle:
    players: pd.DataFrame
    scouts: pd.DataFrame
    interactions: pd.DataFrame


def _parse_array(value: object) -> List[str]:
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return []
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    text = str(value).strip()
    if not text:
        return []
    try:
        parsed = json.loads(text)
        if isinstance(parsed, list):
            return [str(item).strip() for item in parsed if str(item).strip()]
    except Exception:
        pass
    try:
        parsed = ast.literal_eval(text)
        if isinstance(parsed, list):
            return [str(item).strip() for item in parsed if str(item).strip()]
    except Exception:
        pass
    parts = [part.strip() for part in text.replace("[", "").replace("]", "").split(",")]
    return [part.strip("'\"") for part in parts if part.strip("'\"")]


def _normalize_skill_column_names(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    for alias, canonical in SKILL_ALIASES.items():
        if alias in out.columns and canonical not in out.columns:
            out = out.rename(columns={alias: canonical})
    for skill in SKILL_NAMES:
        if skill not in out.columns:
            out[skill] = 0.0
    return out


def _safe_numeric(series: pd.Series, default: float = 0.0) -> pd.Series:
    return pd.to_numeric(series, errors="coerce").fillna(default)


def _age_from_birthdate(series: pd.Series) -> pd.Series:
    birth = pd.to_datetime(series, errors="coerce")
    now = pd.Timestamp.now(tz=None).normalize()
    years = (now - birth).dt.days / 365.25
    return years.fillna(0).clip(lower=0)


def _factorize_series(series: pd.Series) -> pd.Series:
    filled = series.fillna("").astype(str)
    codes, _ = pd.factorize(filled)
    return pd.Series(codes, index=series.index).replace(-1, 0).astype(int)


def _canonicalize_players(players: pd.DataFrame) -> pd.DataFrame:
    out = players.copy()
    out = _normalize_skill_column_names(out)

    if "player_id" not in out.columns and "user_id" in out.columns:
        out["player_id"] = out["user_id"]
    out["player_id"] = out["player_id"].astype(str)

    if "age" not in out.columns and "date_of_birth" in out.columns:
        out["age"] = _age_from_birthdate(out["date_of_birth"])

    out["position_id"] = _factorize_series(out.get("position", out.get("position_id", pd.Series([""] * len(out)))))
    out["city_id"] = _factorize_series(out.get("city", pd.Series([""] * len(out))))
    out["country_id"] = _factorize_series(out.get("country", pd.Series([""] * len(out))))
    out["availability_id"] = _factorize_series(out.get("availability_status", pd.Series([""] * len(out))))
    out["club_id"] = _factorize_series(out.get("club_name", pd.Series([""] * len(out))))

    if "secondary_positions_count" not in out.columns:
        if "secondary_positions" in out.columns:
            out["secondary_positions_count"] = out["secondary_positions"].apply(lambda v: len(_parse_array(v)))
        else:
            out["secondary_positions_count"] = 0

    out["age"] = _safe_numeric(out.get("age", pd.Series([0] * len(out))))
    out["height_cm"] = _safe_numeric(out.get("height_cm", pd.Series([0] * len(out))))
    out["weight_kg"] = _safe_numeric(out.get("weight_kg", pd.Series([0] * len(out))))
    out["ai_score"] = _safe_numeric(out.get("ai_score", pd.Series([0] * len(out))))
    out["profile_completeness"] = _safe_numeric(out.get("profile_completeness", pd.Series([0] * len(out))))
    out["total_posts"] = _safe_numeric(out.get("total_posts", pd.Series([0] * len(out))))
    out["total_likes"] = _safe_numeric(out.get("total_likes", pd.Series([0] * len(out))))
    out["total_views"] = _safe_numeric(out.get("total_views", pd.Series([0] * len(out))))
    out["is_verified"] = _safe_numeric(out.get("is_verified", pd.Series([0] * len(out))))
    out["is_featured"] = _safe_numeric(out.get("is_featured", pd.Series([0] * len(out))))

    for skill in SKILL_NAMES:
        out[skill] = _safe_numeric(out.get(skill, pd.Series([0.0] * len(out))))

    if "player_id" not in out.columns:
        out["player_id"] = [f"player_{i}" for i in range(len(out))]

    keep_cols = [
        "player_id",
        "age",
        "position_id",
        "city_id",
        "country_id",
        "availability_id",
        "club_id",
        "secondary_positions_count",
        "height_cm",
        "weight_kg",
        "ai_score",
        "profile_completeness",
        "total_posts",
        "total_likes",
        "total_views",
        "is_verified",
        "is_featured",
        "position",
        "city",
        "country",
        "availability_status",
        "club_name",
        "preferred_foot",
        *SKILL_NAMES,
    ]
    existing = [c for c in keep_cols if c in out.columns]
    return out[existing].copy()


def _canonicalize_scouts(scouts: pd.DataFrame) -> pd.DataFrame:
    out = scouts.copy()

    if "scout_id" not in out.columns and "user_id" in out.columns:
        out["scout_id"] = out["user_id"]
    out["scout_id"] = out["scout_id"].astype(str)

    out["organization_type_id"] = _factorize_series(out.get("organization_type", pd.Series([""] * len(out))))
    out["verification_status_id"] = _factorize_series(out.get("verification_status", pd.Series([""] * len(out))))
    out["city_id"] = _factorize_series(out.get("city", pd.Series([""] * len(out))))
    out["country_id"] = _factorize_series(out.get("country", pd.Series([""] * len(out))))
    out["profile_completeness"] = _safe_numeric(out.get("profile_completeness", pd.Series([0] * len(out))))
    out["years_experience"] = _safe_numeric(out.get("years_experience", pd.Series([0] * len(out))))
    out["total_notes"] = _safe_numeric(out.get("total_notes", pd.Series([0] * len(out))))

    if "scouting_positions" in out.columns:
        out["scouting_positions_count"] = out["scouting_positions"].apply(lambda v: len(_parse_array(v)))
        out["preferred_positions"] = out["scouting_positions"].apply(_parse_array)
    else:
        out["scouting_positions_count"] = 0
        out["preferred_positions"] = [[] for _ in range(len(out))]

    for skill in SKILL_NAMES:
        min_col = f"min_{skill}"
        if min_col not in out.columns:
            out[min_col] = 0.5

    if "countries_covered" in out.columns:
        out["countries_covered_count"] = out["countries_covered"].apply(lambda v: len(_parse_array(v)))
        out["covered_countries"] = out["countries_covered"].apply(_parse_array)
    else:
        out["countries_covered_count"] = 0
        out["covered_countries"] = [[] for _ in range(len(out))]

    if "scout_id" not in out.columns:
        out["scout_id"] = [f"scout_{i}" for i in range(len(out))]

    keep_cols = [
        "scout_id",
        "organization_type_id",
        "verification_status_id",
        "city_id",
        "country_id",
        "profile_completeness",
        "years_experience",
        "total_notes",
        "scouting_positions_count",
        "countries_covered_count",
        *[f"min_{skill}" for skill in SKILL_NAMES],
        "preferred_positions",
        "covered_countries",
        "organization",
        "organization_type",
        "verification_status",
        "scouting_positions",
        "countries_covered",
    ]
    existing = [c for c in keep_cols if c in out.columns]
    return out[existing].copy()


def _build_interactions_from_schema(players: pd.DataFrame, scouts: pd.DataFrame, root: Path) -> pd.DataFrame:
    rows: List[Dict[str, object]] = []
    timestamp = 1

    connections_path = root / "connections.csv"
    if connections_path.exists():
        connections = pd.read_csv(connections_path)
        for _, row in connections.iterrows():
            status = str(row.get("status", "pending")).lower()
            event_type = {
                "accepted": "contact",
                "pending": "view",
                "rejected": "reject",
                "blocked": "reject",
            }.get(status, "view")
            weight = {
                "contact": 1.0,
                "view": 0.4,
                "reject": 0.0,
            }[event_type]
            rows.append(
                {
                    "scout_id": str(row.get("scout_id")),
                    "player_id": str(row.get("player_id")),
                    "event_type": event_type,
                    "weight": weight,
                    "timestamp": timestamp,
                }
            )
            timestamp += 1

    favorites_path = root / "favorites.csv"
    if favorites_path.exists():
        favorites = pd.read_csv(favorites_path)
        for _, row in favorites.iterrows():
            if str(row.get("favorited_type", "")).lower() != "player":
                continue
            rows.append(
                {
                    "scout_id": str(row.get("user_id")),
                    "player_id": str(row.get("favorited_id")),
                    "event_type": "shortlist",
                    "weight": 0.8,
                    "timestamp": timestamp,
                }
            )
            timestamp += 1

    scout_notes_path = root / "scout_notes.csv"
    if scout_notes_path.exists():
        notes = pd.read_csv(scout_notes_path)
        for _, row in notes.iterrows():
            rows.append(
                {
                    "scout_id": str(row.get("scout_id")),
                    "player_id": str(row.get("player_id")),
                    "event_type": "like",
                    "weight": 0.7,
                    "timestamp": timestamp,
                }
            )
            timestamp += 1

    if not rows:
        raise ValueError("No usable interaction evidence found in schema export directory.")

    interactions = pd.DataFrame(rows)
    interactions["scout_id"] = interactions["scout_id"].astype(str)
    interactions["player_id"] = interactions["player_id"].astype(str)
    interactions["event_type"] = interactions["event_type"].astype(str).str.lower()
    interactions["weight"] = _safe_numeric(interactions["weight"])
    interactions["timestamp"] = pd.to_numeric(interactions["timestamp"], errors="coerce").fillna(0).astype(int)
    return interactions


def load_dataset_from_schema_export_dir(data_dir: str) -> DatasetBundle:
    root = Path(data_dir)
    player_profiles_path = root / "player_profiles.csv"
    scout_profiles_path = root / "scout_profiles.csv"

    if not player_profiles_path.exists() or not scout_profiles_path.exists():
        raise FileNotFoundError("Expected player_profiles.csv and scout_profiles.csv in schema export directory")

    players = pd.read_csv(player_profiles_path)
    scouts = pd.read_csv(scout_profiles_path)
    interactions = _build_interactions_from_schema(players, scouts, root)

    players = _canonicalize_players(players)
    scouts = _canonicalize_scouts(scouts)

    return DatasetBundle(players=players, scouts=scouts, interactions=interactions)


def _ensure_columns(df: pd.DataFrame, required: List[str], df_name: str) -> None:
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(f"{df_name} is missing required columns: {missing}")


def _ensure_min_pref_columns(scouts: pd.DataFrame) -> pd.DataFrame:
    out = scouts.copy()
    for skill in SKILL_NAMES:
        col = f"min_{skill}"
        if col not in out.columns:
            out[col] = 0.5
    return out


def _ensure_skill_columns(players: pd.DataFrame) -> pd.DataFrame:
    out = players.copy()
    for skill in SKILL_NAMES:
        if skill not in out.columns:
            out[skill] = 0.5
    return out


def _ensure_interaction_weight(interactions: pd.DataFrame) -> pd.DataFrame:
    out = interactions.copy()
    if "weight" not in out.columns:
        out["weight"] = out["event_type"].map(EVENT_WEIGHTS).fillna(0.2)
    return out


def load_dataset_from_csv_dir(data_dir: str) -> DatasetBundle:
    """Load production dataset from CSV files.

    Expected files in data_dir:
    - players.csv / scouts.csv / interactions.csv for compact exports, or
    - player_profiles.csv / scout_profiles.csv plus schema tables for raw exports
    """
    root = Path(data_dir)
    if (root / "player_profiles.csv").exists() and (root / "scout_profiles.csv").exists():
        return load_dataset_from_schema_export_dir(data_dir)

    players_path = root / "players.csv"
    scouts_path = root / "scouts.csv"
    interactions_path = root / "interactions.csv"

    if not players_path.exists() or not scouts_path.exists() or not interactions_path.exists():
        raise FileNotFoundError(
            "Expected either players.csv/scouts.csv/interactions.csv or player_profiles.csv/scout_profiles.csv exports"
        )

    players = _canonicalize_players(pd.read_csv(players_path))
    scouts = _canonicalize_scouts(pd.read_csv(scouts_path))
    interactions = pd.read_csv(interactions_path)
    interactions["scout_id"] = interactions["scout_id"].astype(str)
    interactions["player_id"] = interactions["player_id"].astype(str)
    interactions["event_type"] = interactions["event_type"].astype(str).str.lower()
    if "weight" not in interactions.columns:
        interactions["weight"] = interactions["event_type"].map(EVENT_WEIGHTS).fillna(0.2)
    interactions["timestamp"] = pd.to_numeric(interactions["timestamp"], errors="coerce").fillna(0).astype(int)

    return DatasetBundle(players=players, scouts=scouts, interactions=interactions)


def _normalize_rows(x: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(x, axis=1, keepdims=True) + 1e-9
    return x / norms


def generate_synthetic_dataset(
    n_players: int = 500,
    n_scouts: int = 50,
    seed: int = 7,
) -> DatasetBundle:
    rng = np.random.default_rng(seed)

    positions = 8
    cities = 12
    countries = 9

    player_skills = np.clip(rng.normal(0.6, 0.2, size=(n_players, len(SKILL_NAMES))), 0.0, 1.0)

    players = pd.DataFrame(
        {
            "player_id": [f"player_{i}" for i in range(n_players)],
            "position_id": rng.integers(0, positions, size=n_players),
            "city_id": rng.integers(0, cities, size=n_players),
            "country_id": rng.integers(0, countries, size=n_players),
            "age": rng.integers(16, 30, size=n_players),
            "height_cm": rng.integers(160, 199, size=n_players),
            "weight_kg": rng.integers(55, 95, size=n_players),
            "availability_id": rng.integers(0, 3, size=n_players),
            "club_id": rng.integers(0, 60, size=n_players),
            "secondary_positions_count": rng.integers(0, 3, size=n_players),
            "ai_score": np.round(rng.uniform(45, 95, size=n_players), 2),
            "profile_completeness": np.round(rng.uniform(50, 100, size=n_players), 2),
            "total_posts": rng.integers(0, 40, size=n_players),
            "total_likes": rng.integers(0, 500, size=n_players),
            "total_views": rng.integers(100, 4000, size=n_players),
            "is_verified": rng.integers(0, 2, size=n_players),
            "is_featured": rng.integers(0, 2, size=n_players),
        }
    )

    for i, name in enumerate(SKILL_NAMES):
        players[name] = player_skills[:, i]

    scout_pref = np.clip(rng.normal(0.58, 0.22, size=(n_scouts, len(SKILL_NAMES))), 0.0, 1.0)
    scouts = pd.DataFrame(
        {
            "scout_id": [f"scout_{i}" for i in range(n_scouts)],
            "city_id": rng.integers(0, cities, size=n_scouts),
            "country_id": rng.integers(0, countries, size=n_scouts),
            "years_experience": rng.integers(1, 18, size=n_scouts),
            "organization_type_id": rng.integers(0, 3, size=n_scouts),
            "verification_status_id": rng.integers(0, 3, size=n_scouts),
            "profile_completeness": np.round(rng.uniform(40, 100, size=n_scouts), 2),
            "scouting_positions_count": rng.integers(1, 4, size=n_scouts),
            "countries_covered_count": rng.integers(1, 4, size=n_scouts),
            "scouting_positions": [[str(int(v)) for v in rng.choice(positions, size=int(rng.integers(1, 4)), replace=False)] for _ in range(n_scouts)],
            "countries_covered": [[str(int(v)) for v in rng.choice(countries, size=int(rng.integers(1, 4)), replace=False)] for _ in range(n_scouts)],
        }
    )

    interactions_rows = []
    timestamp = 1

    for scout_idx, scout_id in enumerate(scouts["scout_id"].to_numpy()):
        scout_row = scouts.iloc[scout_idx]
        pref_vec = scout_pref[scout_idx]
        preferred_positions = _parse_array(scout_row["scouting_positions"])
        pref_pos = {int(pos) % positions for pos in preferred_positions} or {0}
        scout_country = int(scout_row["country_id"])

        scored_candidates: List[Tuple[int, float]] = []
        for _, p in players.iterrows():
            pskills = p[SKILL_NAMES].to_numpy(dtype=np.float32)
            sim = float(np.dot(pref_vec, pskills) / ((np.linalg.norm(pref_vec) * np.linalg.norm(pskills)) + 1e-9))
            loc_bonus = 0.06 if int(p["country_id"]) == scout_country else 0.0
            pos_bonus = 0.08 if int(p["position_id"]) in pref_pos else 0.0
            verification_bonus = 0.03 if int(p["is_verified"]) == 1 else 0.0
            score = sim + loc_bonus + pos_bonus + verification_bonus
            scored_candidates.append((str(p["player_id"]), score))

        scored_candidates.sort(key=lambda x: x[1], reverse=True)
        viewed_players = [pid for pid, _ in scored_candidates[:80]]

        for rank, player_id in enumerate(viewed_players):
            pscore = scored_candidates[rank][1]
            watch_seconds = float(np.clip(20 + (pscore * 90), 5, 120))
            event = "view"
            if pscore > 0.88 and rank < 18:
                event = "contact"
            elif pscore > 0.82 and rank < 24:
                event = "shortlist"
            elif pscore > 0.75 and rank < 36:
                event = "like"
            elif pscore < 0.50 and rank > 55:
                event = "reject"

            interactions_rows.append(
                {
                    "scout_id": str(scout_id),
                    "player_id": str(player_id),
                    "event_type": event,
                    "weight": EVENT_WEIGHTS[event],
                    "watch_seconds": watch_seconds,
                    "timestamp": timestamp,
                }
            )
            timestamp += 1

    interactions = pd.DataFrame(interactions_rows)
    return DatasetBundle(players=players, scouts=scouts, interactions=interactions)


def temporal_train_test_split(interactions: pd.DataFrame, test_ratio: float = 0.2) -> Tuple[pd.DataFrame, pd.DataFrame]:
    # Split each scout's interaction timeline independently to avoid leaving
    # entire scouts unseen during training.
    train_parts = []
    test_parts = []

    for _, grp in interactions.groupby("scout_id"):
        grp_sorted = grp.sort_values("timestamp").reset_index(drop=True)
        split_idx = int(len(grp_sorted) * (1.0 - test_ratio))

        if split_idx <= 0:
            split_idx = max(1, len(grp_sorted) - 1)
        if split_idx >= len(grp_sorted):
            split_idx = len(grp_sorted) - 1

        train_parts.append(grp_sorted.iloc[:split_idx])
        test_parts.append(grp_sorted.iloc[split_idx:])

    train_df = pd.concat(train_parts, ignore_index=True).sort_values("timestamp").reset_index(drop=True)
    test_df = pd.concat(test_parts, ignore_index=True).sort_values("timestamp").reset_index(drop=True)
    return train_df, test_df


def save_dataset(bundle: DatasetBundle, output_dir: str) -> Dict[str, str]:
    players_path = f"{output_dir}/players.csv"
    scouts_path = f"{output_dir}/scouts.csv"
    interactions_path = f"{output_dir}/interactions.csv"
    bundle.players.to_csv(players_path, index=False)
    bundle.scouts.to_csv(scouts_path, index=False)
    bundle.interactions.to_csv(interactions_path, index=False)
    return {"players": players_path, "scouts": scouts_path, "interactions": interactions_path}
