from typing import Dict, List, Set
import math


def precision_at_k(recommended: List[int], relevant: Set[int], k: int) -> float:
    if k <= 0:
        return 0.0
    topk = recommended[:k]
    if not topk:
        return 0.0
    hits = sum(1 for pid in topk if pid in relevant)
    return hits / len(topk)


def recall_at_k(recommended: List[int], relevant: Set[int], k: int) -> float:
    if not relevant:
        return 0.0
    topk = recommended[:k]
    hits = sum(1 for pid in topk if pid in relevant)
    return hits / len(relevant)


def ndcg_at_k(recommended: List[int], relevant: Set[int], k: int) -> float:
    if k <= 0 or not relevant:
        return 0.0
    dcg = 0.0
    for i, pid in enumerate(recommended[:k], start=1):
        if pid in relevant:
            dcg += 1.0 / math.log2(i + 1)
    ideal_hits = min(k, len(relevant))
    idcg = sum(1.0 / math.log2(i + 1) for i in range(1, ideal_hits + 1))
    if idcg == 0:
        return 0.0
    return dcg / idcg


def summarize_ranking_metrics(per_scout_results: Dict[int, Dict[str, float]]) -> Dict[str, float]:
    if not per_scout_results:
        return {"precision@10": 0.0, "recall@10": 0.0, "ndcg@10": 0.0}
    p = sum(v["precision@10"] for v in per_scout_results.values()) / len(per_scout_results)
    r = sum(v["recall@10"] for v in per_scout_results.values()) / len(per_scout_results)
    n = sum(v["ndcg@10"] for v in per_scout_results.values()) / len(per_scout_results)
    return {"precision@10": p, "recall@10": r, "ndcg@10": n}


def quality_score_100(metrics: Dict[str, float], scale: float = 0.75) -> float:
    weighted = 0.35 * metrics["precision@10"] + 0.35 * metrics["recall@10"] + 0.30 * metrics["ndcg@10"]
    if scale <= 0:
        scale = 0.75
    return round(100.0 * min(weighted / scale, 1.0), 2)
