"""Unit tests for SQLite caching, idempotency, and link extraction."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import MagicMock, patch

from pipeline.db import PipelineDB, compute_hash
from pipeline.ingest import (
    extract_youtube_links,
    hydrate_discovered_videos,
    is_domain_relevant,
)
from pipeline.schemas import Endorsement, VideoClassification


def test_extract_youtube_links_handles_formats() -> None:
    text = (
        "Check https://www.youtube.com/watch?v=kCc8FmEb1nY and "
        "https://youtu.be/VMj-3S1tku0 plus https://youtube.com/shorts/abcdefghijk "
        "and dup https://www.youtube.com/watch?v=kCc8FmEb1nY"
    )
    links = extract_youtube_links(text)
    assert links == [
        ("kCc8FmEb1nY", False),
        ("VMj-3S1tku0", False),
        ("abcdefghijk", True),
    ]


def test_domain_relevance_filter() -> None:
    assert is_domain_relevant("Best reinforcement learning lecture for PPO") is True
    assert is_domain_relevant("Great sourdough bread recipe video") is False


def test_sqlite_classification_cache_resume(tmp_path: Path) -> None:
    db_path = tmp_path / "cache.sqlite3"
    cls = VideoClassification(
        track_id="llms-transformers",
        subtopics=["attention-mechanism", "transformer-architecture"],
        format="code_along",
        difficulty="intermediate",
        prerequisites=["backpropagation"],
        summary="Builds a character-level GPT model from scratch in PyTorch. Walks through causal self-attention and training loops.",
        endorsements=[
            Endorsement(
                source="hacker_news",
                year=2024,
                quote="Best single coding lecture for understanding Transformer internals.",
            )
        ],
    )
    key = compute_hash({"video_id": "kCc8FmEb1nY", "v": 1})

    with PipelineDB(db_path) as db:
        assert db.get_cached_classification("kCc8FmEb1nY", key) is None
        db.save_classification("kCc8FmEb1nY", key, "gemini-helium", cls)
        db.commit()

    # Re-open DB to verify persistence across interrupted runs
    with PipelineDB(db_path) as db:
        hit = db.get_cached_classification("kCc8FmEb1nY", key)
        assert hit is not None
        assert hit.track_id == "llms-transformers"
        assert db.get_cached_classification("kCc8FmEb1nY", "different-hash") is None


def test_hydrate_discovered_videos_via_oembed_fallback(tmp_path: Path) -> None:
    db_path = tmp_path / "hydrate.sqlite3"
    fake_resp = MagicMock()
    fake_resp.status_code = 200
    fake_resp.json.return_value = {
        "title": "Sample Verified Lecture",
        "author_name": "MIT OpenCourseWare",
    }
    fake_client = MagicMock()
    fake_client.get.return_value = fake_resp
    fake_client.__enter__.return_value = fake_client
    fake_client.__exit__.return_value = None

    with PipelineDB(db_path) as db:
        with patch("pipeline.ingest.httpx.Client", return_value=fake_client):
            count = hydrate_discovered_videos(db, ["kCc8FmEb1nY", "kCc8FmEb1nY"], api_key="")
        assert count == 1
        videos = db.get_videos()
        assert len(videos) == 1
        assert videos[0].video_id == "kCc8FmEb1nY"
        assert videos[0].channel == "MIT OpenCourseWare"
        # Calling again should skip already-persisted rows
        with patch("pipeline.ingest.httpx.Client", return_value=fake_client):
            second_count = hydrate_discovered_videos(db, ["kCc8FmEb1nY"], api_key="")
        assert second_count == 0
