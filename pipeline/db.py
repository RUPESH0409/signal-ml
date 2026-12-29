"""SQLite persistence and resumable cache layer for SignalML pipeline."""

from __future__ import annotations

import hashlib
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .schemas import FilterResult, RawMention, StanceLabel, VideoCandidate, VideoClassification

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS videos (
    video_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    channel TEXT NOT NULL,
    duration_sec INTEGER NOT NULL,
    published_year INTEGER NOT NULL,
    is_math_explainer INTEGER NOT NULL DEFAULT 0,
    is_shorts_url INTEGER NOT NULL DEFAULT 0,
    course_id TEXT,
    course_order INTEGER,
    playlist_id TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS raw_mentions (
    mention_id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL,
    source TEXT NOT NULL,
    author_hash TEXT NOT NULL,
    text TEXT NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    url TEXT NOT NULL DEFAULT '',
    is_shorts_url INTEGER NOT NULL DEFAULT 0,
    stance TEXT,
    stance_confidence REAL,
    FOREIGN KEY (video_id) REFERENCES videos(video_id)
);

CREATE INDEX IF NOT EXISTS idx_mentions_video ON raw_mentions(video_id);

CREATE TABLE IF NOT EXISTS filter_results (
    video_id TEXT PRIMARY KEY,
    kept INTEGER NOT NULL,
    signal_score REAL NOT NULL,
    longevity_raw REAL NOT NULL,
    distinct_users INTEGER NOT NULL,
    distinct_months INTEGER NOT NULL,
    distinct_years_mentioned INTEGER NOT NULL,
    distinct_sources INTEGER NOT NULL,
    recommendation_count INTEGER NOT NULL,
    spike_ratio REAL NOT NULL,
    penalties_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS classifications (
    video_id TEXT PRIMARY KEY,
    input_hash TEXT NOT NULL,
    model TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS youtube_metadata (
    video_id TEXT PRIMARY KEY,
    title TEXT,
    channel TEXT,
    duration_sec INTEGER,
    published_year INTEGER,
    playlist_id TEXT,
    source TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
    course_id TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
    run_id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode TEXT NOT NULL,
    stages TEXT NOT NULL,
    stats_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def compute_hash(payload: Any) -> str:
    serialized = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()[:24]


class PipelineDB:
    """Thin SQLite wrapper providing idempotent upserts and classification caching."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(str(db_path))
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript(SCHEMA_SQL)
        self.conn.commit()

    def close(self) -> None:
        self.conn.close()

    def __enter__(self) -> PipelineDB:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def upsert_video(self, video: VideoCandidate) -> None:
        self.conn.execute(
            """
            INSERT INTO videos (
                video_id, title, channel, duration_sec, published_year,
                is_math_explainer, is_shorts_url, course_id, course_order,
                playlist_id, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(video_id) DO UPDATE SET
                title=excluded.title,
                channel=excluded.channel,
                duration_sec=excluded.duration_sec,
                published_year=excluded.published_year,
                is_math_explainer=excluded.is_math_explainer,
                is_shorts_url=excluded.is_shorts_url,
                course_id=excluded.course_id,
                course_order=excluded.course_order,
                playlist_id=excluded.playlist_id,
                updated_at=excluded.updated_at
            """,
            (
                video.video_id,
                video.title,
                video.channel,
                video.duration_sec,
                video.published_year,
                int(video.is_math_explainer),
                int(video.is_shorts_url),
                video.course_id,
                video.course_order,
                video.playlist_id,
                utc_now_iso(),
            ),
        )

    def upsert_mention(self, mention: RawMention) -> None:
        self.conn.execute(
            """
            INSERT INTO raw_mentions (
                mention_id, video_id, source, author_hash, text,
                year, month, url, is_shorts_url, stance, stance_confidence
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(mention_id) DO UPDATE SET
                text=excluded.text,
                year=excluded.year,
                month=excluded.month,
                stance=COALESCE(excluded.stance, raw_mentions.stance),
                stance_confidence=COALESCE(
                    excluded.stance_confidence, raw_mentions.stance_confidence
                )
            """,
            (
                mention.mention_id,
                mention.video_id,
                mention.source,
                mention.author_hash,
                mention.text,
                mention.year,
                mention.month,
                mention.url,
                int(mention.is_shorts_url),
                mention.stance,
                mention.stance_confidence,
            ),
        )

    def upsert_course(self, course_id: str, payload: dict[str, Any]) -> None:
        self.conn.execute(
            """
            INSERT INTO courses (course_id, payload_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(course_id) DO UPDATE SET
                payload_json=excluded.payload_json,
                updated_at=excluded.updated_at
            """,
            (course_id, json.dumps(payload, ensure_ascii=False), utc_now_iso()),
        )

    def save_filter_result(self, result: FilterResult) -> None:
        self.conn.execute(
            """
            INSERT INTO filter_results (
                video_id, kept, signal_score, longevity_raw,
                distinct_users, distinct_months, distinct_years_mentioned,
                distinct_sources, recommendation_count, spike_ratio,
                penalties_json, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(video_id) DO UPDATE SET
                kept=excluded.kept,
                signal_score=excluded.signal_score,
                longevity_raw=excluded.longevity_raw,
                distinct_users=excluded.distinct_users,
                distinct_months=excluded.distinct_months,
                distinct_years_mentioned=excluded.distinct_years_mentioned,
                distinct_sources=excluded.distinct_sources,
                recommendation_count=excluded.recommendation_count,
                spike_ratio=excluded.spike_ratio,
                penalties_json=excluded.penalties_json,
                updated_at=excluded.updated_at
            """,
            (
                result.video_id,
                int(result.kept),
                result.signal_score,
                result.longevity_raw,
                result.distinct_users,
                result.distinct_months,
                result.distinct_years_mentioned,
                result.distinct_sources,
                result.recommendation_count,
                result.spike_ratio,
                json.dumps(result.penalties),
                utc_now_iso(),
            ),
        )

    def update_mention_stance(
        self, mention_id: str, stance: StanceLabel, confidence: float
    ) -> None:
        self.conn.execute(
            "UPDATE raw_mentions SET stance=?, stance_confidence=? WHERE mention_id=?",
            (stance, confidence, mention_id),
        )

    def get_cached_classification(
        self, video_id: str, input_hash: str
    ) -> VideoClassification | None:
        row = self.conn.execute(
            "SELECT input_hash, payload_json FROM classifications WHERE video_id=?",
            (video_id,),
        ).fetchone()
        if not row or row["input_hash"] != input_hash:
            return None
        return VideoClassification.model_validate_json(row["payload_json"])

    def save_classification(
        self,
        video_id: str,
        input_hash: str,
        model: str,
        classification: VideoClassification,
    ) -> None:
        self.conn.execute(
            """
            INSERT INTO classifications (video_id, input_hash, model, payload_json, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(video_id) DO UPDATE SET
                input_hash=excluded.input_hash,
                model=excluded.model,
                payload_json=excluded.payload_json,
                updated_at=excluded.updated_at
            """,
            (
                video_id,
                input_hash,
                model,
                classification.model_dump_json(),
                utc_now_iso(),
            ),
        )

    def save_youtube_metadata(
        self,
        video_id: str,
        title: str | None,
        channel: str | None,
        duration_sec: int | None,
        published_year: int | None,
        playlist_id: str | None,
        source: str,
    ) -> None:
        self.conn.execute(
            """
            INSERT INTO youtube_metadata (
                video_id, title, channel, duration_sec, published_year,
                playlist_id, source, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(video_id) DO UPDATE SET
                title=COALESCE(excluded.title, youtube_metadata.title),
                channel=COALESCE(excluded.channel, youtube_metadata.channel),
                duration_sec=COALESCE(excluded.duration_sec, youtube_metadata.duration_sec),
                published_year=COALESCE(excluded.published_year, youtube_metadata.published_year),
                playlist_id=COALESCE(excluded.playlist_id, youtube_metadata.playlist_id),
                source=excluded.source,
                updated_at=excluded.updated_at
            """,
            (video_id, title, channel, duration_sec, published_year, playlist_id, source, utc_now_iso()),
        )

    def get_videos(self) -> list[VideoCandidate]:
        rows = self.conn.execute("SELECT * FROM videos ORDER BY video_id").fetchall()
        return [
            VideoCandidate(
                video_id=r["video_id"],
                title=r["title"],
                channel=r["channel"],
                duration_sec=r["duration_sec"],
                published_year=r["published_year"],
                is_math_explainer=bool(r["is_math_explainer"]),
                is_shorts_url=bool(r["is_shorts_url"]),
                course_id=r["course_id"],
                course_order=r["course_order"],
                playlist_id=r["playlist_id"],
            )
            for r in rows
        ]

    def get_mentions(self, video_id: str | None = None) -> list[RawMention]:
        if video_id:
            rows = self.conn.execute(
                "SELECT * FROM raw_mentions WHERE video_id=? ORDER BY year, month",
                (video_id,),
            ).fetchall()
        else:
            rows = self.conn.execute(
                "SELECT * FROM raw_mentions ORDER BY video_id, year, month"
            ).fetchall()
        return [
            RawMention(
                mention_id=r["mention_id"],
                video_id=r["video_id"],
                source=r["source"],
                author_hash=r["author_hash"],
                text=r["text"],
                year=r["year"],
                month=r["month"],
                url=r["url"],
                is_shorts_url=bool(r["is_shorts_url"]),
                stance=r["stance"],
                stance_confidence=r["stance_confidence"],
            )
            for r in rows
        ]

    def get_filter_results(self, kept_only: bool = False) -> list[FilterResult]:
        query = "SELECT * FROM filter_results"
        if kept_only:
            query += " WHERE kept=1"
        query += " ORDER BY signal_score DESC, video_id ASC"
        rows = self.conn.execute(query).fetchall()
        return [
            FilterResult(
                video_id=r["video_id"],
                kept=bool(r["kept"]),
                signal_score=r["signal_score"],
                longevity_raw=r["longevity_raw"],
                distinct_users=r["distinct_users"],
                distinct_months=r["distinct_months"],
                distinct_years_mentioned=r["distinct_years_mentioned"],
                distinct_sources=r["distinct_sources"],
                recommendation_count=r["recommendation_count"],
                spike_ratio=r["spike_ratio"],
                penalties=json.loads(r["penalties_json"]),
            )
            for r in rows
        ]

    def get_classification(self, video_id: str) -> VideoClassification | None:
        row = self.conn.execute(
            "SELECT payload_json FROM classifications WHERE video_id=?", (video_id,)
        ).fetchone()
        return VideoClassification.model_validate_json(row["payload_json"]) if row else None

    def get_courses(self) -> list[dict[str, Any]]:
        rows = self.conn.execute("SELECT payload_json FROM courses ORDER BY course_id").fetchall()
        return [json.loads(r["payload_json"]) for r in rows]

    def record_run(self, mode: str, stages: list[str], stats: dict[str, Any]) -> None:
        self.conn.execute(
            "INSERT INTO pipeline_runs (mode, stages, stats_json, created_at) VALUES (?, ?, ?, ?)",
            (mode, ",".join(stages), json.dumps(stats), utc_now_iso()),
        )

    def commit(self) -> None:
        self.conn.commit()
