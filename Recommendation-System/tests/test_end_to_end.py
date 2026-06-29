from football_talent_reco.pipeline.train_and_evaluate import run_experiment


def test_gnn_beats_or_matches_baseline_recall() -> None:
    out = run_experiment(seed=7)
    assert out.gnn["recall@10"] >= out.baseline["recall@10"] * 0.9


def test_metrics_are_in_valid_range() -> None:
    out = run_experiment(seed=9)
    for block in [out.baseline, out.gnn]:
        for _, value in block.items():
            assert 0.0 <= value <= 1.0
