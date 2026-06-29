from dataclasses import dataclass
from typing import Dict, List, Tuple
import numpy as np
import pandas as pd
import torch
from torch import nn
import torch.nn.functional as F

from football_talent_reco.data import SKILL_NAMES
from football_talent_reco.graph import GraphData


EVENT_POSITIVE_WEIGHT = {
    "view": 0.35,
    "like": 0.70,
    "shortlist": 0.90,
    "contact": 1.00,
}


def _event_strength(event_type: str, fallback: float = 0.35) -> float:
    return float(EVENT_POSITIVE_WEIGHT.get(str(event_type).lower(), fallback))


class GraphSAGELayer(nn.Module):
    def __init__(self, in_dim: int, out_dim: int):
        super().__init__()
        self.lin_self = nn.Linear(in_dim, out_dim)
        self.lin_neigh = nn.Linear(in_dim, out_dim)

    def forward(self, x: torch.Tensor, edge_index: torch.Tensor, edge_weight: torch.Tensor) -> torch.Tensor:
        src, dst = edge_index
        messages = x[src] * edge_weight.unsqueeze(1)
        agg = torch.zeros_like(x)
        agg.index_add_(0, dst, messages)

        deg = torch.zeros(x.size(0), device=x.device)
        deg.index_add_(0, dst, edge_weight)
        deg = deg.clamp(min=1e-6).unsqueeze(1)

        neigh_mean = agg / deg
        out = self.lin_self(x) + self.lin_neigh(neigh_mean)
        return F.relu(out)


class GraphSAGERecommender(nn.Module):
    def __init__(self, in_dim: int, hidden_dim: int = 128, emb_dim: int = 64):
        super().__init__()
        self.layer1 = GraphSAGELayer(in_dim, hidden_dim)
        self.layer2 = GraphSAGELayer(hidden_dim, emb_dim)

    def encode(self, x: torch.Tensor, edge_index: torch.Tensor, edge_weight: torch.Tensor) -> torch.Tensor:
        h = self.layer1(x, edge_index, edge_weight)
        z = self.layer2(h, edge_index, edge_weight)
        return F.normalize(z, p=2, dim=1)

    def score_pairs(self, z: torch.Tensor, scout_nodes: torch.Tensor, player_nodes: torch.Tensor) -> torch.Tensor:
        scout_vec = z[scout_nodes]
        player_vec = z[player_nodes]
        return (scout_vec * player_vec).sum(dim=1)


@dataclass
class TrainedGNN:
    model: GraphSAGERecommender
    graph_data: GraphData
    players: pd.DataFrame
    scouts: pd.DataFrame
    train_interactions: pd.DataFrame
    embeddings: np.ndarray

    def __post_init__(self) -> None:
        self.players_indexed = self.players.set_index("player_id")
        self.scouts_indexed = self.scouts.set_index("scout_id")
        self.scout_profile_by_skill: Dict[str, np.ndarray] = {}

        positive = self.train_interactions[self.train_interactions["event_type"].isin(["view", "like", "shortlist", "contact"])]
        pop = positive.groupby("player_id").size().to_dict()
        if pop:
            max_pop = max(pop.values())
            self.player_popularity = {str(pid): float(v) / max_pop for pid, v in pop.items()}
        else:
            self.player_popularity = {}

        # Build per-scout skill profile from historically positive players.
        for sid, grp in positive.groupby(positive["scout_id"].astype(str)):
            pids = grp["player_id"].astype(str).tolist()
            rows = self.players[self.players["player_id"].astype(str).isin(pids)]
            if rows.empty:
                continue
            weights = np.array([_event_strength(event_type) for event_type in grp["event_type"].astype(str).tolist()], dtype=np.float32)
            skill_rows = rows.set_index(rows["player_id"].astype(str)).loc[pids, SKILL_NAMES].to_numpy(dtype=np.float32)
            if float(weights.sum()) > 0:
                vec = np.average(skill_rows, axis=0, weights=weights)
            else:
                vec = skill_rows.mean(axis=0)
            self.scout_profile_by_skill[str(sid)] = vec

    @staticmethod
    def _to_list(value: object) -> List[str]:
        if isinstance(value, list):
            return [str(v).strip() for v in value if str(v).strip()]
        text = str(value or "").strip()
        if not text:
            return []
        text = text.strip("[]")
        parts = [p.strip().strip("'\"") for p in text.split(",")]
        return [p for p in parts if p]

    def _content_score(self, scout_id: str, player_id: str) -> float:
        if scout_id not in self.scouts_indexed.index or player_id not in self.players_indexed.index:
            return 0.0

        scout = self.scouts_indexed.loc[scout_id]
        player = self.players_indexed.loc[player_id]

        pref = scout[[f"min_{c}" for c in SKILL_NAMES]].to_numpy(dtype=np.float32)
        skills = player[SKILL_NAMES].to_numpy(dtype=np.float32)
        sim = float(np.dot(pref, skills) / ((np.linalg.norm(pref) * np.linalg.norm(skills)) + 1e-9))

        preferred_positions = scout.get("preferred_positions", scout.get("scouting_positions", []))
        preferred_positions = set(map(str, self._to_list(preferred_positions)))
        player_position = str(player.get("position", player.get("position_id", "")))
        pos_bonus = 0.10 if player_position in preferred_positions else 0.0

        covered_countries = scout.get("covered_countries", scout.get("countries_covered", []))
        covered_countries = set(map(str, self._to_list(covered_countries)))
        player_country = str(player.get("country", player.get("country_id", "")))
        loc_bonus = 0.05 if player_country in covered_countries else 0.0

        availability = str(player.get("availability_status", player.get("availability_id", "available"))).lower()
        availability_bonus = 0.08 if availability in {"available", "0"} else -0.03

        ai_score = float(player.get("ai_score", 0.0)) / 100.0
        activity_bonus = min(float(player.get("total_views", 0.0)) / 8000.0, 0.12)
        completeness_bonus = min(float(player.get("profile_completeness", 0.0)) / 100.0, 1.0) * 0.06
        featured_bonus = 0.04 if float(player.get("is_featured", 0.0)) >= 1.0 else 0.0

        return sim + pos_bonus + loc_bonus + availability_bonus + (0.08 * ai_score) + activity_bonus + completeness_bonus + featured_bonus

    def _historical_profile_score(self, scout_id: str, player_id: str) -> float:
        profile = self.scout_profile_by_skill.get(str(scout_id))
        if profile is None:
            return 0.0
        if player_id not in self.players_indexed.index:
            return 0.0
        skills = self.players_indexed.loc[player_id][SKILL_NAMES].to_numpy(dtype=np.float32)
        return float(np.dot(profile, skills) / ((np.linalg.norm(profile) * np.linalg.norm(skills)) + 1e-9))

    def recommend(self, scout_id: int, k: int = 10, exclude_seen: bool = True) -> List[Tuple[int, float]]:
        scout_key = str(scout_id)
        if scout_key not in self.graph_data.scout_to_node:
            return []

        s_node = self.graph_data.scout_to_node[scout_key]
        seen = set()
        if exclude_seen:
            seen = set(
                self.train_interactions[self.train_interactions["scout_id"].astype(str) == scout_key]["player_id"].astype(str).tolist()
            )

        candidate_ids = list(self.graph_data.player_to_node.keys())
        if seen and len(seen) >= len(candidate_ids):
            seen = set()

        scout_emb = self.embeddings[s_node]
        raw_gnn: List[Tuple[str, float]] = []
        for pid, p_node in self.graph_data.player_to_node.items():
            if pid in seen:
                continue
            p_emb = self.embeddings[p_node]
            score = float(np.dot(scout_emb, p_emb))
            raw_gnn.append((str(pid), score))

        if not raw_gnn:
            return []

        raw_vals = np.array([s for _, s in raw_gnn], dtype=np.float32)
        smin = float(raw_vals.min())
        smax = float(raw_vals.max())
        if smax - smin < 1e-9:
            gnn_norm = {pid: 0.0 for pid, _ in raw_gnn}
        else:
            gnn_norm = {pid: float((score - smin) / (smax - smin)) for pid, score in raw_gnn}

        recall_scored: List[Tuple[str, float]] = []
        final_components: Dict[str, Tuple[float, float, float, float]] = {}
        for pid, gnn_score in gnn_norm.items():
            content = self._content_score(scout_key, pid)
            profile_sim = self._historical_profile_score(scout_key, pid)
            popularity = self.player_popularity.get(pid, 0.0)

            recall_score = 0.45 * gnn_score + 0.35 * profile_sim + 0.20 * content
            recall_scored.append((pid, float(recall_score)))
            final_components[pid] = (float(gnn_score), float(content), float(profile_sim), float(popularity))

        shortlist_size = min(len(recall_scored), max(80, 4 * k))
        recall_scored.sort(key=lambda x: x[1], reverse=True)
        shortlist_ids = [pid for pid, _ in recall_scored[:shortlist_size]]

        scored: List[Tuple[str, float]] = []
        for pid in shortlist_ids:
            gnn_score, content, profile_sim, popularity = final_components[pid]
            final_score = 0.43 * gnn_score + 0.27 * content + 0.25 * profile_sim + 0.05 * popularity
            scored.append((pid, float(final_score)))

        scored.sort(key=lambda x: x[1], reverse=True)
        return scored[:k]


def train_gnn(
    graph_data: GraphData,
    interactions_train: pd.DataFrame,
    players: pd.DataFrame,
    scouts: pd.DataFrame,
    epochs: int = 25,
    lr: float = 2e-3,
    hard_negative_ratio: float = 0.4,
    seed: int = 7,
) -> TrainedGNN:
    torch.manual_seed(seed)
    np.random.seed(seed)

    x = torch.tensor(graph_data.node_features, dtype=torch.float32)
    edge_index = torch.tensor(graph_data.edge_index, dtype=torch.long)
    edge_weight = torch.tensor(graph_data.edge_weight, dtype=torch.float32)

    model = GraphSAGERecommender(in_dim=x.size(1), hidden_dim=128, emb_dim=64)
    optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=1e-5)

    positives = interactions_train[interactions_train["event_type"].isin(["view", "like", "shortlist", "contact"])]
    if positives.empty:
        positives = interactions_train.copy()

    scout_hist: Dict[int, set] = (
        interactions_train.groupby(interactions_train["scout_id"].astype(str))["player_id"].apply(lambda s: set(s.astype(str).tolist())).to_dict()
    )
    all_player_ids = np.array(list(graph_data.player_to_node.keys()), dtype=object)

    for _ in range(epochs):
        model.train()
        z = model.encode(x, edge_index, edge_weight)

        pos_scout_nodes = []
        pos_player_nodes = []
        neg_player_nodes = []
        pos_event_weights = []

        for _, row in positives.sample(frac=1.0).iterrows():
            sid = str(row["scout_id"])
            pid = str(row["player_id"])
            if sid not in graph_data.scout_to_node or pid not in graph_data.player_to_node:
                continue

            pos_scout_nodes.append(graph_data.scout_to_node[sid])
            pos_player_nodes.append(graph_data.player_to_node[pid])
            event_type = str(row.get("event_type", "view")).lower()
            ew = float(row.get("weight", EVENT_POSITIVE_WEIGHT.get(event_type, 0.35)))
            pos_event_weights.append(max(0.1, ew))

            seen = scout_hist.get(sid, set())
            available = np.array([pid_value for pid_value in all_player_ids if str(pid_value) not in seen], dtype=object)
            if available.size == 0:
                available = all_player_ids

            if np.random.rand() < hard_negative_ratio:
                pos_vec = players[players["player_id"].astype(str) == pid][SKILL_NAMES].to_numpy(dtype=np.float32)
                cand = players[players["player_id"].astype(str).isin(available.astype(str))][["player_id", *SKILL_NAMES]]
                cskill = cand[SKILL_NAMES].to_numpy(dtype=np.float32)
                sims = (cskill @ pos_vec.T).reshape(-1)
                hard_idx = int(np.argmax(sims))
                neg_pid = str(cand.iloc[hard_idx]["player_id"])
            else:
                neg_pid = str(np.random.choice(available))

            neg_player_nodes.append(graph_data.player_to_node[neg_pid])

        if not pos_scout_nodes:
            continue

        scout_t = torch.tensor(pos_scout_nodes, dtype=torch.long)
        pos_t = torch.tensor(pos_player_nodes, dtype=torch.long)
        neg_t = torch.tensor(neg_player_nodes, dtype=torch.long)
        sample_w = torch.tensor(pos_event_weights, dtype=torch.float32)
        sample_w = sample_w / sample_w.mean().clamp(min=1e-6)

        pos_scores = model.score_pairs(z, scout_t, pos_t)
        neg_scores = model.score_pairs(z, scout_t, neg_t)

        rank_loss = (-torch.log(torch.sigmoid(pos_scores - neg_scores) + 1e-9) * sample_w).mean()
        contrastive = (F.relu(0.4 - pos_scores + neg_scores) * sample_w).mean()
        reg = 1e-4 * (z[scout_t].pow(2).mean() + z[pos_t].pow(2).mean() + z[neg_t].pow(2).mean())
        loss = rank_loss + 0.25 * contrastive + reg

        optimizer.zero_grad()
        loss.backward()
        optimizer.step()

    model.eval()
    with torch.no_grad():
        emb = model.encode(x, edge_index, edge_weight).cpu().numpy()

    return TrainedGNN(
        model=model,
        graph_data=graph_data,
        players=players,
        scouts=scouts,
        train_interactions=interactions_train,
        embeddings=emb,
    )
