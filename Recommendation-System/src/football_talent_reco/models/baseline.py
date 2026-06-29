from dataclasses import dataclass
from typing import Dict, List, Tuple
import numpy as np
import pandas as pd

from football_talent_reco.data import SKILL_NAMES


@dataclass
class BaselineRecommender:
    players: pd.DataFrame
    scouts: pd.DataFrame
    interactions_train: pd.DataFrame

    def __post_init__(self) -> None:
        self.skill_cols = SKILL_NAMES
        self.player_popularity = self._compute_player_popularity()
        self.players_indexed = self.players.set_index("player_id")
        self.scouts_indexed = self.scouts.set_index("scout_id")

    def _compute_player_popularity(self) -> Dict[int, float]:
        positive = self.interactions_train[self.interactions_train["event_type"].isin(["like", "shortlist", "contact"])]
        pop = positive.groupby("player_id").size().to_dict()
        if not pop:
            return {}
        max_pop = max(pop.values())
        return {str(pid): float(v) / max_pop for pid, v in pop.items()}

    def _score(self, scout_id: int, player_row: pd.Series) -> float:
        scout = self.scouts_indexed.loc[str(scout_id)]
        pref = scout[[f"min_{c}" for c in self.skill_cols]].to_numpy(dtype=np.float32)
        skills = player_row[self.skill_cols].to_numpy(dtype=np.float32)
        sim = float(np.dot(pref, skills) / ((np.linalg.norm(pref) * np.linalg.norm(skills)) + 1e-9))

        preferred_positions = scout.get("preferred_positions", scout.get("scouting_positions", []))
        if isinstance(preferred_positions, str):
            preferred_positions = [p.strip() for p in preferred_positions.strip("[]").split(",") if p.strip()]
        player_position = str(player_row.get("position", player_row.get("position_id", "")))
        pos_bonus = 0.15 if player_position in set(map(str, preferred_positions)) else 0.0

        covered_countries = scout.get("covered_countries", scout.get("countries_covered", []))
        if isinstance(covered_countries, str):
            covered_countries = [p.strip() for p in covered_countries.strip("[]").split(",") if p.strip()]
        player_country = str(player_row.get("country", player_row.get("country_id", "")))
        loc_bonus = 0.08 if player_country in set(map(str, covered_countries)) else 0.0

        availability = str(player_row.get("availability_status", player_row.get("availability_id", "available"))).lower()
        availability_bonus = 0.12 if availability in {"available", "0"} else -0.05

        popularity = self.player_popularity.get(str(player_row.name), 0.0)
        ai_score = float(player_row.get("ai_score", 0.0)) / 100.0
        verification_bonus = 0.05 if float(player_row.get("is_verified", 0.0)) >= 1.0 else 0.0
        activity_bonus = min(float(player_row.get("total_views", 0.0)) / 5000.0, 0.2)

        return 0.45 * sim + 0.15 * popularity + 0.1 * ai_score + activity_bonus + verification_bonus + pos_bonus + loc_bonus + availability_bonus

    def recommend(self, scout_id: int, k: int = 10, exclude_seen: bool = True) -> List[Tuple[int, float]]:
        seen = set()
        if exclude_seen:
            seen = set(
                self.interactions_train[self.interactions_train["scout_id"].astype(str) == str(scout_id)]["player_id"].astype(str).tolist()
            )

        candidate_ids = [str(player_id) for player_id in self.players_indexed.index.tolist()]
        if seen and len(seen) >= len(candidate_ids):
            seen = set()

        scored = []
        for player_id, row in self.players_indexed.iterrows():
            pid = str(player_id)
            if pid in seen:
                continue
            scored.append((pid, self._score(scout_id, row)))

        scored.sort(key=lambda x: x[1], reverse=True)
        return scored[:k]
