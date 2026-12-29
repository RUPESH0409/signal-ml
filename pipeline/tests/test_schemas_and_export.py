"""Unit tests for Pydantic schema compliance and ToS-safe open bundle export."""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

import pytest

from pipeline.config import FILTER_WEIGHTS
from pipeline.db import PipelineDB
from pipeline.export import assert_no_forbidden_keys, parse_iso8601_duration, run_export
from pipeline.filter import run_filter
from pipeline.ingest import run_ingest
from pipeline.schemas import CatalogVideo, Course, DatasetStats, OpenDatasetVideo, Track


def test_parse_iso8601_duration() -> None:
    assert parse_iso8601_duration("PT1H56M20S") == 6980
    assert parse_iso8601_duration("PT45M") == 2700
    assert parse_iso8601_duration("PT59S") == 59
    assert parse_iso8601_duration("INVALID") == 0


def test_assert_no_forbidden_keys_blocks_tos_violations() -> None:
    with pytest.raises(ValueError, match="view_count"):
        assert_no_forbidden_keys(
            [{"video_id": "kCc8FmEb1nY", "view_count": 100000}],
            FILTER_WEIGHTS.forbidden_open_export_keys,
        )
    with pytest.raises(ValueError, match="description"):
        assert_no_forbidden_keys(
            [{"video_id": "kCc8FmEb1nY", "nested": {"description": "raw youtube desc"}}],
            FILTER_WEIGHTS.forbidden_open_export_keys,
        )


def test_demo_seed_export_schemas_and_tos_safety(tmp_path: Path) -> None:
    db_path = tmp_path / "test.sqlite3"
    out_dir = tmp_path / "out"

    with PipelineDB(db_path) as db:
        run_ingest(db, demo_seed=True)
        run_filter(db)
        stats = run_export(db, out_dir=out_dir, mode="demo_seed")

    assert stats.total_videos >= 60
    assert stats.total_courses >= 8
    assert stats.total_tracks == 6
    assert stats.total_subtopics >= 60

    catalog_raw = json.loads((out_dir / "catalog.json").read_text(encoding="utf-8"))
    courses_raw = json.loads((out_dir / "courses.json").read_text(encoding="utf-8"))
    tracks_raw = json.loads((out_dir / "tracks.json").read_text(encoding="utf-8"))
    stats_raw = json.loads((out_dir / "stats.json").read_text(encoding="utf-8"))

    # Validate every record strictly against Pydantic schemas
    catalog = [CatalogVideo.model_validate(item) for item in catalog_raw]
    courses = [Course.model_validate(item) for item in courses_raw]
    tracks = [Track.model_validate(item) for item in tracks_raw]
    DatasetStats.model_validate(stats_raw)

    assert len({v.track_id for v in catalog}) == 6
    assert all(len(c.video_ids) >= 2 for c in courses)
    assert len(tracks) == 6

    # Inspect dataset-open.zip strictly for ToS-safe projection
    zip_path = out_dir / "dataset-open.zip"
    assert zip_path.exists()
    with zipfile.ZipFile(zip_path) as zf:
        names = set(zf.namelist())
        assert {"catalog-signal.json", "courses.json", "tracks.json", "enrich_youtube.py", "DATA.md"}.issubset(names)
        open_rows = json.loads(zf.read("catalog-signal.json").decode("utf-8"))
        assert_no_forbidden_keys(open_rows, FILTER_WEIGHTS.forbidden_open_export_keys)
        for row in open_rows:
            OpenDatasetVideo.model_validate(row)
            assert "title" not in row
            assert "channel" not in row
            assert "view_count" not in row
            assert "subscriber_count" not in row
            assert "description" not in row
