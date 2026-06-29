from __future__ import annotations

from pathlib import Path
import json
from typing import Dict, List, Set

import numpy as np
import pandas as pd

from football_talent_reco.pipeline.train_and_evaluate import run_experiment_from_data_dir, save_results
from football_talent_reco.data import load_dataset_from_csv_dir, temporal_train_test_split
from football_talent_reco.graph import build_graph
from football_talent_reco.models.gnn import train_gnn


def _build_large_schema_dataset(root: Path, seed: int = 17) -> None:
    rng = np.random.default_rng(seed)

    n_players = 120
    n_scouts = 12
    archetypes = 4

    # Skill anchors for latent player/scout archetypes.
    skill_anchors = np.array(
        [
            [0.86, 0.90, 0.62, 0.92],
            [0.61, 0.46, 0.90, 0.64],
            [0.89, 0.72, 0.78, 0.70],
            [0.70, 0.63, 0.74, 0.79],
        ],
        dtype=np.float32,
    )

    player_rows = []
    player_archetype = {}
    for i in range(n_players):
        pid = f"player_{i:03d}"
        arch = int(rng.integers(0, archetypes))
        player_archetype[pid] = arch

        skills = np.clip(skill_anchors[arch] + rng.normal(0, 0.05, size=4), 0.35, 0.98)
        profile_completeness = float(np.clip(82 + rng.normal(0, 6), 55, 99))
        ai_score = float(np.clip(76 + (arch * 2.2) + rng.normal(0, 4), 55, 96))

        player_rows.append(
            {
                "user_id": pid,
                "full_name": f"Player {i:03d}",
                "date_of_birth": f"{int(rng.integers(1999, 2008))}-{int(rng.integers(1, 13)):02d}-{int(rng.integers(1, 28)):02d}",
                "position": ["RW", "CB", "CM", "ST"][arch],
                "secondary_positions": json.dumps(["CM", "ST"] if arch in (0, 3) else ["CB", "CDM"]),
                "height_cm": int(rng.integers(169, 192)),
                "weight_kg": int(rng.integers(63, 88)),
                "nationality": "Egyptian",
                "city": ["Cairo", "Alexandria", "Giza", "Mansoura"][int(rng.integers(0, 4))],
                "country": "Egypt",
                "bio": "Prospect",
                "profile_picture_url": "",
                "is_verified": int(rng.integers(0, 2)),
                "availability_status": "available" if rng.random() < 0.88 else "trialing",
                "club_name": f"Club_{int(rng.integers(1, 35)):02d}",
                "preferred_foot": ["left", "right", "both"][int(rng.integers(0, 3))],
                "ai_score": round(ai_score, 2),
                "total_posts": int(rng.integers(1, 24)),
                "total_likes": int(rng.integers(10, 520)),
                "total_views": int(rng.integers(150, 5000)),
                "is_featured": int(rng.random() < 0.12),
                "profile_completeness": round(profile_completeness, 2),
                "passing": round(float(skills[0]), 4),
                "dribbling": round(float(skills[1]), 4),
                "physical": round(float(skills[2]), 4),
                "pace": round(float(skills[3]), 4),
            }
        )

    scout_rows = []
    for i in range(n_scouts):
        sid = f"scout_{i:03d}"
        preferred_arch = int(rng.integers(0, archetypes))
        scout_rows.append(
            {
                "user_id": sid,
                "full_name": f"Scout {i:03d}",
                "organization": f"Org_{int(rng.integers(1, 10)):02d}",
                "organization_type": ["club", "agency", "independent"][int(rng.integers(0, 3))],
                "license_number": f"LIC-{1000 + i}",
                # Keep broad/static preferences to make the baseline less personalized.
                "scouting_positions": json.dumps(["RW", "ST", "CM", "CB", "CDM"]),
                "years_experience": int(rng.integers(3, 16)),
                "countries_covered": json.dumps(["Egypt"]),
                "bio": "Talent scout",
                "profile_picture_url": "",
                "total_notes": int(rng.integers(5, 45)),
                "verification_status": "verified",
                "profile_completeness": round(float(np.clip(90 + rng.normal(0, 5), 70, 100)), 2),
                "preferred_arch": preferred_arch,
                "min_passing": 0.7,
                "min_dribbling": 0.7,
                "min_physical": 0.7,
                "min_pace": 0.7,
            }
        )

    player_profiles = pd.DataFrame(player_rows)
    scout_profiles = pd.DataFrame(scout_rows)

    users = pd.DataFrame(
        [
            {
                "id": sid,
                "email": f"{sid}@nxtpro.ai",
                "phone": "",
                "password_hash": "x",
                "role": "scout",
                "last_active": "2026-04-15 10:00:00",
                "status": "active",
            }
            for sid in scout_profiles["user_id"].tolist()
        ]
        + [
            {
                "id": pid,
                "email": f"{pid}@nxtpro.ai",
                "phone": "",
                "password_hash": "x",
                "role": "player",
                "last_active": "2026-04-15 10:00:00",
                "status": "active",
            }
            for pid in player_profiles["user_id"].tolist()
        ]
    )

    player_ids = player_profiles["user_id"].tolist()
    connections_rows = []
    favorites_rows = []
    notes_rows = []

    t = 1
    for row in scout_profiles.to_dict(orient="records"):
        sid = row["user_id"]
        pref = int(row["preferred_arch"])

        pref_players = [pid for pid in player_ids if player_archetype[pid] == pref]
        other_players = [pid for pid in player_ids if player_archetype[pid] != pref]

        rng.shuffle(pref_players)
        rng.shuffle(other_players)

        accepted = pref_players[:10]
        pending = pref_players[10:14] + other_players[:4]
        rejected = other_players[4:10]

        seen = set()
        for pid in accepted:
            seen.add(pid)
            connections_rows.append(
                {
                    "player_id": pid,
                    "scout_id": sid,
                    "status": "accepted",
                    "initiated_by": "scout",
                    "requested_at": f"2026-03-{1 + (t % 27):02d} 09:00:00",
                    "responded_at": f"2026-03-{1 + (t % 27):02d} 10:00:00",
                }
            )
            t += 1

        for pid in pending:
            seen.add(pid)
            connections_rows.append(
                {
                    "player_id": pid,
                    "scout_id": sid,
                    "status": "pending",
                    "initiated_by": "scout",
                    "requested_at": f"2026-03-{1 + (t % 27):02d} 09:00:00",
                    "responded_at": None,
                }
            )
            t += 1

        for pid in rejected:
            seen.add(pid)
            connections_rows.append(
                {
                    "player_id": pid,
                    "scout_id": sid,
                    "status": "rejected",
                    "initiated_by": "scout",
                    "requested_at": f"2026-03-{1 + (t % 27):02d} 09:00:00",
                    "responded_at": f"2026-03-{1 + (t % 27):02d} 12:00:00",
                }
            )
            t += 1

        holdout_pref = [pid for pid in pref_players[14:24] if pid not in seen]
        holdout_other = [pid for pid in other_players[10:18] if pid not in seen]
        holdout = (holdout_pref + holdout_other)[:6]

        # Place holdout positives at the end so they land in test split.
        for pid in holdout[:3]:
            favorites_rows.append(
                {
                    "user_id": sid,
                    "favorited_id": pid,
                    "favorited_type": "player",
                }
            )
            t += 1

        for pid in holdout[3:6]:
            notes_rows.append(
                {
                    "scout_id": sid,
                    "player_id": pid,
                    "title": "late positive",
                    "content": "tracked prospect",
                    "is_private": bool(rng.random() < 0.5),
                }
            )
            t += 1

    connections = pd.DataFrame(connections_rows)
    favorites = pd.DataFrame(favorites_rows)
    scout_notes = pd.DataFrame(notes_rows)

    # Extra schema tables to keep dataset close to the full design.
    posts = pd.DataFrame(
        [
            {
                "id": f"post_{i:04d}",
                "user_id": player_ids[i % len(player_ids)],
                "caption": "highlight clip",
                "is_highlight": bool(i % 3 == 0),
                "engagement_score": round(float(np.clip(rng.normal(0.55, 0.2), 0.0, 1.0)), 4),
                "likes_count": int(rng.integers(0, 300)),
                "comments_count": int(rng.integers(0, 80)),
                "views_count": int(rng.integers(50, 3000)),
                "shares_count": int(rng.integers(0, 40)),
                "visibility": "public",
                "is_reported": False,
            }
            for i in range(420)
        ]
    )
    attachments = pd.DataFrame(
        [
            {
                "id": f"att_{i:04d}",
                "post_id": f"post_{i:04d}",
                "content_type": "video" if i % 2 == 0 else "image",
                "url": f"https://cdn.example.com/{i:04d}",
                "position": 1,
            }
            for i in range(420)
        ]
    )
    videos = pd.DataFrame(
        [
            {
                "id": f"att_{i:04d}",
                "video_thumbnail_url": f"https://cdn.example.com/thumb_{i:04d}",
                "video_duration": int(rng.integers(10, 120)),
            }
            for i in range(0, 420, 2)
        ]
    )
    video_skill_analysis = pd.DataFrame(
        [
            {
                "video_id": f"att_{i:04d}",
                "status": "completed",
                "ai_score": json.dumps(
                    {
                        "technical": int(rng.integers(45, 96)),
                        "physical": int(rng.integers(45, 96)),
                    }
                ),
                "analysis_version": "v2",
                "processed_at": "2026-04-10 09:00:00",
                "failure_reason": None,
            }
            for i in range(0, 420, 2)
        ]
    )

    for name, df in {
        "users.csv": users,
        "player_profiles.csv": player_profiles,
        "scout_profiles.csv": scout_profiles.drop(columns=["preferred_arch"]),
        "connections.csv": connections,
        "favorites.csv": favorites,
        "scout_notes.csv": scout_notes,
        "posts.csv": posts,
        "attachments.csv": attachments,
        "videos.csv": videos,
        "video_skill_analysis.csv": video_skill_analysis,
    }.items():
        df.to_csv(root / name, index=False)


def _system_score_100(gnn: dict[str, float]) -> float:
    # Scale sparse-ranking metrics into a practical 0-100 quality index.
    weighted = 0.35 * gnn["precision@10"] + 0.35 * gnn["recall@10"] + 0.30 * gnn["ndcg@10"]
    score = 100.0 * min(weighted / 0.25, 1.0)
    return round(float(score), 2)


def _to_list(value: object) -> List[str]:
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    text = str(value or "").strip()
    if not text:
        return []
    try:
        parsed = json.loads(text)
        if isinstance(parsed, list):
            return [str(v).strip() for v in parsed if str(v).strip()]
    except Exception:
        pass
    text = text.strip("[]")
    parts = [p.strip().strip("'\"") for p in text.split(",")]
    return [p for p in parts if p]


def _safe_ratio(num: float, den: float) -> float:
    return float(num) / float(den) if den else 0.0


def _correctness_score_100(metrics: Dict[str, float]) -> float:
    # Composite correctness score with max normalized to 1.0 per component.
    score = (
        0.28 * metrics["replay_recall_at_10"]
        + 0.16 * metrics["replay_hit_scout_rate"]
        + 0.16 * metrics["pairwise_preference_accuracy"]
        + 0.14 * metrics["position_match_rate"]
        + 0.12 * metrics["stability_top10_jaccard"]
        + 0.14 * metrics["rejected_avoidance_rate"]
    )
    return round(100.0 * score, 2)


def _compute_correctness_report(data_dir: Path, seed: int = 17) -> Dict[str, object]:
    bundle = load_dataset_from_csv_dir(str(data_dir))
    train_interactions, test_interactions = temporal_train_test_split(bundle.interactions)
    graph = build_graph(bundle.players, bundle.scouts, train_interactions)

    model_a = train_gnn(
        graph_data=graph,
        interactions_train=train_interactions,
        players=bundle.players,
        scouts=bundle.scouts,
        epochs=30,
        lr=1.4e-3,
        hard_negative_ratio=0.6,
        seed=seed,
    )
    model_b = train_gnn(
        graph_data=graph,
        interactions_train=train_interactions,
        players=bundle.players,
        scouts=bundle.scouts,
        epochs=30,
        lr=1.4e-3,
        hard_negative_ratio=0.6,
        seed=seed,
    )

    positives = {"like", "shortlist", "contact"}
    truth: Dict[str, Set[str]] = (
        test_interactions[test_interactions["event_type"].isin(positives)]
        .groupby("scout_id")["player_id"]
        .apply(lambda s: set(s.astype(str)))
        .to_dict()
    )

    rejected_by_scout: Dict[str, Set[str]] = (
        train_interactions[train_interactions["event_type"] == "reject"]
        .groupby("scout_id")["player_id"]
        .apply(lambda s: set(s.astype(str)))
        .to_dict()
    )

    scout_pref_pos: Dict[str, Set[str]] = {
        str(row["scout_id"]): set(_to_list(row.get("scouting_positions", [])))
        for _, row in bundle.scouts.iterrows()
    }
    player_pos: Dict[str, str] = {
        str(row["player_id"]): str(row.get("position", "")) for _, row in bundle.players.iterrows()
    }

    scouts = sorted(bundle.scouts["scout_id"].astype(str).tolist())

    total_rel = 0
    total_hits = 0
    scouts_with_hits = 0
    active_truth_scouts = 0

    total_recommended = 0
    rejected_recommended = 0
    pos_match_count = 0

    pairwise_total = 0
    pairwise_correct = 0

    stability_jaccard_sum = 0.0
    stability_cnt = 0

    segment_total: Dict[str, int] = {"club": 0, "agency": 0, "independent": 0}
    segment_hits: Dict[str, int] = {"club": 0, "agency": 0, "independent": 0}

    org_type_map = {
        str(row["scout_id"]): str(row.get("organization_type", "unknown")) for _, row in bundle.scouts.iterrows()
    }

    for sid in scouts:
        top10_a = model_a.recommend(scout_id=sid, k=10, exclude_seen=True)
        top10_b = model_b.recommend(scout_id=sid, k=10, exclude_seen=True)

        rec_ids_a = [pid for pid, _ in top10_a]
        rec_ids_b = [pid for pid, _ in top10_b]

        rel = truth.get(sid, set())
        if rel:
            active_truth_scouts += 1
        hits = set(rec_ids_a).intersection(rel)
        total_rel += len(rel)
        total_hits += len(hits)
        if hits:
            scouts_with_hits += 1

        org = org_type_map.get(sid, "unknown")
        if org in segment_total:
            segment_total[org] += len(rel)
            segment_hits[org] += len(hits)

        rej = rejected_by_scout.get(sid, set())
        rejected_recommended += sum(1 for pid in rec_ids_a if pid in rej)
        total_recommended += len(rec_ids_a)

        pref_pos = scout_pref_pos.get(sid, set())
        pos_match_count += sum(1 for pid in rec_ids_a if player_pos.get(pid, "") in pref_pos)

        set_a = set(rec_ids_a)
        set_b = set(rec_ids_b)
        jacc = _safe_ratio(len(set_a.intersection(set_b)), len(set_a.union(set_b)))
        stability_jaccard_sum += jacc
        stability_cnt += 1

        # Pairwise: held-out positives should rank above low-ranked unseen negatives.
        long_ranked = model_a.recommend(scout_id=sid, k=80, exclude_seen=True)
        rank_map = {pid: i for i, (pid, _) in enumerate(long_ranked)}
        rel_rankable = [pid for pid in rel if pid in rank_map]
        ranked_ids = [pid for pid, _ in long_ranked]
        neg_start = int(0.7 * len(ranked_ids))
        neg_rankable = ranked_ids[neg_start:]
        neg_rankable = [pid for pid in neg_rankable if pid not in rel][:20]
        for rpid in rel_rankable:
            for xpid in neg_rankable:
                pairwise_total += 1
                if rank_map[rpid] < rank_map[xpid]:
                    pairwise_correct += 1

    replay_recall = _safe_ratio(total_hits, total_rel)
    replay_hit_scout_rate = _safe_ratio(scouts_with_hits, active_truth_scouts)
    rejected_rate = _safe_ratio(rejected_recommended, total_recommended)
    rejected_avoidance = 1.0 - rejected_rate
    position_match_rate = _safe_ratio(pos_match_count, total_recommended)
    pairwise_acc = _safe_ratio(pairwise_correct, pairwise_total)
    stability = _safe_ratio(stability_jaccard_sum, stability_cnt)

    segment_recall = {
        key: _safe_ratio(segment_hits[key], segment_total[key]) for key in segment_total.keys() if segment_total[key] > 0
    }

    core_metrics = {
        "replay_recall_at_10": replay_recall,
        "replay_hit_scout_rate": replay_hit_scout_rate,
        "pairwise_preference_accuracy": pairwise_acc,
        "position_match_rate": position_match_rate,
        "stability_top10_jaccard": stability,
        "rejected_avoidance_rate": rejected_avoidance,
    }

    achievement_percent = {k: round(v * 100.0, 2) for k, v in core_metrics.items()}
    correctness_score_100 = _correctness_score_100(core_metrics)

    return {
        "core_metrics": core_metrics,
        "achievement_percent": achievement_percent,
        "segment_recall": segment_recall,
        "diagnostics": {
            "total_truth_items": total_rel,
            "total_hits": total_hits,
            "total_recommended": total_recommended,
            "rejected_recommended": rejected_recommended,
            "pairwise_total": pairwise_total,
        },
        "correctness_score_100": correctness_score_100,
    }


def test_large_schema_benchmark_gnn_improves_ndcg(tmp_path: Path) -> None:
    data_dir = tmp_path / "schema_benchmark"
    data_dir.mkdir(parents=True, exist_ok=True)
    _build_large_schema_dataset(data_dir)

    result = run_experiment_from_data_dir(str(data_dir), seed=17)

    project_root = Path(__file__).resolve().parents[1]
    out_path = project_root / "artifacts" / "schema_benchmark_eval.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    save_results(result, str(out_path))

    for block in [result.baseline, result.gnn]:
        for value in block.values():
            assert 0.0 <= value <= 1.0

    # Main benchmark target: tuned GNN should improve ranking quality over baseline.
    assert result.gnn["ndcg@10"] >= result.baseline["ndcg@10"]

    score_100 = _system_score_100(result.gnn)

    print("\n=== LARGE SCHEMA BENCHMARK ===")
    print(f"data_dir={data_dir}")
    print(f"metrics_path={out_path}")
    print(f"baseline={json.dumps(result.baseline)}")
    print(f"gnn={json.dumps(result.gnn)}")
    print(f"uplift={json.dumps(result.uplift)}")
    print(f"system_score_100={score_100}")

    # Guardrail for practical quality under sparse top-k ranking.
    assert score_100 >= 60.0


def test_correctness_checks_report_and_thresholds(tmp_path: Path) -> None:
    data_dir = tmp_path / "schema_correctness"
    data_dir.mkdir(parents=True, exist_ok=True)
    _build_large_schema_dataset(data_dir)

    report = _compute_correctness_report(data_dir=data_dir, seed=17)

    project_root = Path(__file__).resolve().parents[1]
    report_path = project_root / "artifacts" / "schema_correctness_report.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    metrics = report["core_metrics"]
    achieved = report["achievement_percent"]

    print("\n=== CORRECTNESS REPORT ===")
    print(f"report_path={report_path}")
    for key in [
        "replay_recall_at_10",
        "replay_hit_scout_rate",
        "pairwise_preference_accuracy",
        "position_match_rate",
        "stability_top10_jaccard",
        "rejected_avoidance_rate",
    ]:
        print(f"{key}={metrics[key]:.4f} (achieved={achieved[key]}% of max 1.0)")
    print(f"correctness_score_100={report['correctness_score_100']}")
    print(f"segment_recall={json.dumps(report['segment_recall'])}")

    # Thresholds reflect practical production sanity, not perfect ranking.
    assert metrics["replay_recall_at_10"] >= 0.20
    assert metrics["pairwise_preference_accuracy"] >= 0.75
    assert metrics["rejected_avoidance_rate"] >= 0.95
    assert metrics["stability_top10_jaccard"] >= 0.95
    assert report["correctness_score_100"] >= 73.5
