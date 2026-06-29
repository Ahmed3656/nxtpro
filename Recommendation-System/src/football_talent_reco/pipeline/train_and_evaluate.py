from dataclasses import asdict, dataclass
from typing import Dict
import argparse
import json

from football_talent_reco.data import generate_synthetic_dataset, load_dataset_from_csv_dir, temporal_train_test_split
from football_talent_reco.graph import build_graph, build_ground_truth
from football_talent_reco.metrics import precision_at_k, recall_at_k, ndcg_at_k, summarize_ranking_metrics, quality_score_100
from football_talent_reco.models.baseline import BaselineRecommender
from football_talent_reco.models.gnn import train_gnn


@dataclass
class EvaluationOutput:
    baseline: Dict[str, float]
    gnn: Dict[str, float]
    uplift: Dict[str, float]


def evaluate_model(model, ground_truth: Dict[int, set], k: int = 10) -> Dict[str, float]:
    per_scout = {}
    for scout_id, relevant in ground_truth.items():
        recs = model.recommend(scout_id=scout_id, k=k, exclude_seen=True)
        ranked_ids = [pid for pid, _ in recs]
        per_scout[scout_id] = {
            "precision@10": precision_at_k(ranked_ids, relevant, k),
            "recall@10": recall_at_k(ranked_ids, relevant, k),
            "ndcg@10": ndcg_at_k(ranked_ids, relevant, k),
        }
    return summarize_ranking_metrics(per_scout)


def run_experiment(seed: int = 7, epochs: int = 30, hard_negative_ratio: float = 0.4) -> EvaluationOutput:
    bundle = generate_synthetic_dataset(seed=seed)
    return run_experiment_on_bundle(bundle=bundle, seed=seed, epochs=epochs, hard_negative_ratio=hard_negative_ratio)


def run_experiment_on_bundle(bundle, seed: int = 7, epochs: int = 30, hard_negative_ratio: float = 0.4) -> EvaluationOutput:
    train_interactions, test_interactions = temporal_train_test_split(bundle.interactions)

    graph_data = build_graph(bundle.players, bundle.scouts, train_interactions)
    ground_truth = build_ground_truth(test_interactions)

    baseline_model = BaselineRecommender(bundle.players, bundle.scouts, train_interactions)
    baseline_scores = evaluate_model(baseline_model, ground_truth)

    gnn_model = train_gnn(
        graph_data=graph_data,
        interactions_train=train_interactions,
        players=bundle.players,
        scouts=bundle.scouts,
        epochs=epochs,
        lr=1.4e-3,
        hard_negative_ratio=hard_negative_ratio,
        seed=seed,
    )
    gnn_scores = evaluate_model(gnn_model, ground_truth)

    uplift = {}
    for key in baseline_scores.keys():
        base = baseline_scores[key]
        gain = (gnn_scores[key] - base) / max(base, 1e-9)
        uplift[key] = gain

    return EvaluationOutput(baseline=baseline_scores, gnn=gnn_scores, uplift=uplift)


def run_experiment_from_data_dir(data_dir: str, seed: int = 7, epochs: int = 30, hard_negative_ratio: float = 0.4) -> EvaluationOutput:
    bundle = load_dataset_from_csv_dir(data_dir)
    return run_experiment_on_bundle(bundle=bundle, seed=seed, epochs=epochs, hard_negative_ratio=hard_negative_ratio)


def save_results(output: EvaluationOutput, path: str) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(asdict(output), f, indent=2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train and evaluate football talent recommender")
    parser.add_argument("--seed", type=int, default=7, help="Random seed")
    parser.add_argument("--epochs", type=int, default=30, help="Number of GNN training epochs")
    parser.add_argument(
        "--hard-negative-ratio",
        type=float,
        default=0.4,
        help="Fraction of training pairs that use hard negatives",
    )
    parser.add_argument(
        "--data-dir",
        type=str,
        default="",
        help="Directory containing players.csv, scouts.csv, interactions.csv",
    )
    parser.add_argument("--out", type=str, default="", help="Optional output JSON file path")
    args = parser.parse_args()

    if args.data_dir:
        result = run_experiment_from_data_dir(
            data_dir=args.data_dir,
            seed=args.seed,
            epochs=args.epochs,
            hard_negative_ratio=args.hard_negative_ratio,
        )
    else:
        result = run_experiment(seed=args.seed, epochs=args.epochs, hard_negative_ratio=args.hard_negative_ratio)

    if args.out:
        save_results(result, args.out)

    print("Baseline:", result.baseline)
    print("GNN:", result.gnn)
    print("Uplift:", result.uplift)
    print("Quality score 100:", quality_score_100(result.gnn))
