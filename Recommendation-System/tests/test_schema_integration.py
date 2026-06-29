from __future__ import annotations

from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

from football_talent_reco.data import load_dataset_from_csv_dir
from football_talent_reco.pipeline.train_and_evaluate import run_experiment_from_data_dir
from football_talent_reco.serving.api import app


def _write_schema_export(root: Path) -> None:
    players = pd.DataFrame(
        [
            {
                "user_id": "player_01",
                "full_name": "Ahmed Salah",
                "date_of_birth": "2003-05-12",
                "position": "RW",
                "secondary_positions": '["LW", "AM"]',
                "height_cm": 178,
                "weight_kg": 71,
                "nationality": "Egyptian",
                "city": "Cairo",
                "country": "Egypt",
                "bio": "Explosive winger with strong 1v1 ability.",
                "profile_picture_url": "https://cdn.example.com/p1.jpg",
                "is_verified": True,
                "availability_status": "available",
                "club_name": "Nile FC",
                "preferred_foot": "right",
                "ai_score": 86.4,
                "total_posts": 12,
                "total_likes": 240,
                "total_views": 1800,
                "is_featured": True,
                "profile_completeness": 94,
                "passing": 0.72,
                "dribbling": 0.91,
                "physical": 0.68,
                "pace": 0.95,
            },
            {
                "user_id": "player_02",
                "full_name": "Karim Mostafa",
                "date_of_birth": "2002-01-20",
                "position": "CM",
                "secondary_positions": '["CDM"]',
                "height_cm": 181,
                "weight_kg": 75,
                "nationality": "Egyptian",
                "city": "Alexandria",
                "country": "Egypt",
                "bio": "Creative midfielder with good passing range.",
                "profile_picture_url": "https://cdn.example.com/p2.jpg",
                "is_verified": True,
                "availability_status": "available",
                "club_name": "Desert Stars",
                "preferred_foot": "left",
                "ai_score": 82.1,
                "total_posts": 9,
                "total_likes": 180,
                "total_views": 1450,
                "is_featured": False,
                "profile_completeness": 90,
                "passing": 0.94,
                "dribbling": 0.78,
                "physical": 0.71,
                "pace": 0.74,
            },
            {
                "user_id": "player_03",
                "full_name": "Youssef Nabil",
                "date_of_birth": "2004-09-08",
                "position": "CB",
                "secondary_positions": '["RB"]',
                "height_cm": 188,
                "weight_kg": 82,
                "nationality": "Egyptian",
                "city": "Giza",
                "country": "Egypt",
                "bio": "Strong defender with aerial dominance.",
                "profile_picture_url": "https://cdn.example.com/p3.jpg",
                "is_verified": False,
                "availability_status": "trialing",
                "club_name": "River United",
                "preferred_foot": "both",
                "ai_score": 79.8,
                "total_posts": 5,
                "total_likes": 88,
                "total_views": 920,
                "is_featured": False,
                "profile_completeness": 84,
                "passing": 0.61,
                "dribbling": 0.45,
                "physical": 0.92,
                "pace": 0.69,
            },
            {
                "user_id": "player_04",
                "full_name": "Omar Hassan",
                "date_of_birth": "2001-11-02",
                "position": "ST",
                "secondary_positions": '["LW"]',
                "height_cm": 183,
                "weight_kg": 77,
                "nationality": "Egyptian",
                "city": "Cairo",
                "country": "Egypt",
                "bio": "Forward with strong finishing and movement.",
                "profile_picture_url": "https://cdn.example.com/p4.jpg",
                "is_verified": True,
                "availability_status": "available",
                "club_name": "Cairo Eagles",
                "preferred_foot": "right",
                "ai_score": 88.0,
                "total_posts": 15,
                "total_likes": 310,
                "total_views": 2500,
                "is_featured": True,
                "profile_completeness": 97,
                "passing": 0.66,
                "dribbling": 0.83,
                "physical": 0.79,
                "pace": 0.88,
            },
        ]
    )

    scouts = pd.DataFrame(
        [
            {
                "user_id": "scout_01",
                "full_name": "Scout One",
                "organization": "Alpha FC",
                "organization_type": "club",
                "license_number": "LIC-001",
                "scouting_positions": '["RW", "ST", "CM"]',
                "years_experience": 8,
                "countries_covered": '["Egypt", "Morocco"]',
                "bio": "Club scout focusing on attacking talent.",
                "profile_picture_url": "https://cdn.example.com/s1.jpg",
                "total_notes": 4,
                "verification_status": "verified",
                "profile_completeness": 92,
            },
            {
                "user_id": "scout_02",
                "full_name": "Scout Two",
                "organization": "Beta Agency",
                "organization_type": "agency",
                "license_number": "LIC-002",
                "scouting_positions": '["CB", "CDM"]',
                "years_experience": 6,
                "countries_covered": '["Egypt", "Tunisia"]',
                "bio": "Agency scout focused on defensive profiles.",
                "profile_picture_url": "https://cdn.example.com/s2.jpg",
                "total_notes": 3,
                "verification_status": "verified",
                "profile_completeness": 88,
            },
        ]
    )

    connections = pd.DataFrame(
        [
            {"player_id": "player_01", "scout_id": "scout_01", "status": "pending", "initiated_by": "scout", "requested_at": "2026-04-01 09:00:00", "responded_at": None},
            {"player_id": "player_02", "scout_id": "scout_01", "status": "accepted", "initiated_by": "scout", "requested_at": "2026-04-02 09:00:00", "responded_at": "2026-04-04 10:00:00"},
            {"player_id": "player_03", "scout_id": "scout_01", "status": "rejected", "initiated_by": "scout", "requested_at": "2026-04-03 09:00:00", "responded_at": "2026-04-04 11:00:00"},
            {"player_id": "player_04", "scout_id": "scout_01", "status": "accepted", "initiated_by": "scout", "requested_at": "2026-04-05 09:00:00", "responded_at": "2026-04-06 10:00:00"},
            {"player_id": "player_03", "scout_id": "scout_02", "status": "pending", "initiated_by": "scout", "requested_at": "2026-04-01 08:00:00", "responded_at": None},
            {"player_id": "player_01", "scout_id": "scout_02", "status": "accepted", "initiated_by": "player", "requested_at": "2026-04-02 08:00:00", "responded_at": "2026-04-03 08:30:00"},
            {"player_id": "player_04", "scout_id": "scout_02", "status": "rejected", "initiated_by": "scout", "requested_at": "2026-04-04 08:00:00", "responded_at": "2026-04-05 08:30:00"},
            {"player_id": "player_02", "scout_id": "scout_02", "status": "accepted", "initiated_by": "player", "requested_at": "2026-04-06 08:00:00", "responded_at": "2026-04-07 08:30:00"},
        ]
    )

    favorites = pd.DataFrame(
        [
            {"user_id": "scout_01", "favorited_id": "player_04", "favorited_type": "player"},
            {"user_id": "scout_02", "favorited_id": "player_03", "favorited_type": "player"},
        ]
    )

    scout_notes = pd.DataFrame(
        [
            {"scout_id": "scout_01", "player_id": "player_01", "title": "Fast winger", "content": "Strong transition player", "is_private": False},
            {"scout_id": "scout_02", "player_id": "player_03", "title": "Defensive option", "content": "Aerially dominant", "is_private": True},
        ]
    )

    players.to_csv(root / "player_profiles.csv", index=False)
    scouts.to_csv(root / "scout_profiles.csv", index=False)
    connections.to_csv(root / "connections.csv", index=False)
    favorites.to_csv(root / "favorites.csv", index=False)
    scout_notes.to_csv(root / "scout_notes.csv", index=False)


def test_schema_end_to_end_recommendation_pipeline(tmp_path: Path) -> None:
    _write_schema_export(tmp_path)

    out = run_experiment_from_data_dir(str(tmp_path), seed=7)

    for block in [out.baseline, out.gnn]:
        for value in block.values():
            assert 0.0 <= value <= 1.0

    assert out.gnn["recall@10"] >= 0.0
    assert out.gnn["precision@10"] >= 0.0


def test_schema_loader_maps_interaction_signals(tmp_path: Path) -> None:
    _write_schema_export(tmp_path)

    bundle = load_dataset_from_csv_dir(str(tmp_path))
    counts = bundle.interactions["event_type"].value_counts().to_dict()

    assert counts == {
        "contact": 4,
        "view": 2,
        "reject": 2,
        "shortlist": 2,
        "like": 2,
    }
    assert len(bundle.interactions) == 12


def test_schema_api_serving(tmp_path: Path, monkeypatch) -> None:
    _write_schema_export(tmp_path)
    monkeypatch.setenv("RECO_DATA_DIR", str(tmp_path))

    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        metadata = client.get("/metadata")
        assert metadata.status_code == 200
        payload = metadata.json()
        assert payload["data_source"] == str(tmp_path)
        assert payload["num_players"] == 4
        assert payload["num_scouts"] == 2

        recommendations = client.get("/recommend/scout_01?k=2")
        assert recommendations.status_code == 200
        rec_payload = recommendations.json()
        assert rec_payload["scout_id"] == "scout_01"
        assert len(rec_payload["recommendations"]) > 0
        assert all(set(item.keys()) == {"player_id", "score"} for item in rec_payload["recommendations"])
        scores = [item["score"] for item in rec_payload["recommendations"]]
        assert scores == sorted(scores, reverse=True)

        enriched = client.get("/api/scouts/scout_01/recommendations?k=2")
        assert enriched.status_code == 200
        enriched_payload = enriched.json()
        assert enriched_payload["scout_id"] == "scout_01"
        assert enriched_payload["data_source"] == str(tmp_path)
        assert "generated_at" in enriched_payload
        assert len(enriched_payload["recommendations"]) > 0
        first_item = enriched_payload["recommendations"][0]
        assert {"player_id", "score", "full_name", "position", "club_name", "profile_picture_url", "ai_score", "is_verified"}.issuperset(first_item.keys())
