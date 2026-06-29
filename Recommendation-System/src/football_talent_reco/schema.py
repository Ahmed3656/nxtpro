from dataclasses import dataclass
from typing import List


@dataclass
class Player:
    player_id: int
    age: int
    location_id: int
    position_id: int
    budget_expectation: float
    skills: List[float]
    video_embedding: List[float]


@dataclass
class Scout:
    scout_id: int
    location_id: int
    preferred_positions: List[int]
    min_skill_thresholds: List[float]
    budget_limit: float


@dataclass
class Interaction:
    scout_id: int
    player_id: int
    event_type: str
    timestamp: int
    watch_seconds: float
