"""Stage 4: Optional YouTube Data API v3 enrichment and ToS-safe static export."""

from __future__ import annotations

import json
import os
import re
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from .config import DEFAULT_OUT_DIR, FILTER_WEIGHTS, PIPELINE_DATA_DIR
from .db import PipelineDB
from .schemas import (
    CatalogVideo,
    Course,
    DatasetStats,
    OpenDatasetVideo,
    Track,
)

ISO_DURATION_RE = re.compile(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")


def parse_iso8601_duration(value: str) -> int:
    match = ISO_DURATION_RE.fullmatch(value or "")
    if not match:
        return 0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds


def enrich_via_youtube_api(db: PipelineDB, api_key: str) -> int:
    """Enrich duration, channel title, and publish year via YouTube Data API v3.

    Note: Intentionally avoids persisting descriptions, view counts, or subscriber counts.
    """
    videos = db.get_videos()
    updated = 0
    with httpx.Client(timeout=20.0) as client:
        for idx in range(0, len(videos), 50):
            batch = videos[idx : idx + 50]
            ids_param = ",".join(v.video_id for v in batch)
            resp = client.get(
                "https://www.googleapis.com/youtube/v3/videos",
                params={
                    "part": "snippet,contentDetails",
                    "id": ids_param,
                    "key": api_key,
                },
            )
            if resp.status_code != 200:
                continue
            for item in resp.json().get("items", []):
                vid = item["id"]
                snippet = item.get("snippet", {})
                content_details = item.get("contentDetails", {})
                duration_sec = parse_iso8601_duration(content_details.get("duration", ""))
                published_at = snippet.get("publishedAt", "")
                published_year = int(published_at[:4]) if len(published_at) >= 4 else None
                db.save_youtube_metadata(
                    video_id=vid,
                    title=snippet.get("title"),
                    channel=snippet.get("channelTitle"),
                    duration_sec=duration_sec or None,
                    published_year=published_year,
                    playlist_id=None,
                    source="youtube_data_api_v3",
                )
                updated += 1
    db.commit()
    return updated


ENRICH_SCRIPT_TEMPLATE = '''#!/usr/bin/env python3
"""Fetch fresh YouTube metadata for SignalML's ToS-safe open dataset using your own key.

Usage:
  export YOUTUBE_API_KEY="YOUR_KEY"
  python enrich_youtube.py --input catalog-signal.json --output catalog-enriched.json
"""
import argparse
import json
import os
import re
from pathlib import Path

import httpx

ISO_RE = re.compile(r"PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?")

def parse_duration(iso: str) -> int:
    m = ISO_RE.fullmatch(iso or "")
    if not m:
        return 0
    return int(m.group(1) or 0) * 3600 + int(m.group(2) or 0) * 60 + int(m.group(3) or 0)

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="catalog-signal.json")
    parser.add_argument("--output", default="catalog-enriched.json")
    parser.add_argument("--api-key", default=os.getenv("YOUTUBE_API_KEY", ""))
    args = parser.parse_args()
    if not args.api_key:
        raise SystemExit("Provide --api-key or set YOUTUBE_API_KEY")

    rows = json.loads(Path(args.input).read_text(encoding="utf-8"))
    by_id = {r["video_id"]: r for r in rows}
    ids = list(by_id.keys())

    with httpx.Client(timeout=20.0) as client:
        for i in range(0, len(ids), 50):
            batch = ids[i : i + 50]
            resp = client.get(
                "https://www.googleapis.com/youtube/v3/videos",
                params={"part": "snippet,contentDetails", "id": ",".join(batch), "key": args.api_key},
            )
            resp.raise_for_status()
            for item in resp.json().get("items", []):
                rec = by_id[item["id"]]
                rec["title"] = item["snippet"]["title"]
                rec["channel"] = item["snippet"]["channelTitle"]
                rec["published_year"] = int(item["snippet"]["publishedAt"][:4])
                rec["duration_sec"] = parse_duration(item["contentDetails"]["duration"])

    Path(args.output).write_text(json.dumps(list(by_id.values()), indent=2), encoding="utf-8")
    print(f"Enriched {len(by_id)} records -> {args.output}")

if __name__ == "__main__":
    main()
'''


def render_data_md(stats: DatasetStats) -> str:
    track_lines = "\n".join(
        f"| `{track_id}` | {count} |"
        for track_id, count in sorted(stats.videos_per_track.items())
    )
    return f"""# SignalML Open Signal Dataset (`DATA.md`)

A high-signal, ToS-compliant community recommendation index for Data Science and AI videos, lectures, and structured university courses.

Designed so developers, researchers, and AI agents can inspect, query, fork, or build custom curricula directly from static JSON files with zero backend dependency.

## Dataset Snapshot

- **Generated:** `{stats.generated_at}` (`mode: {stats.mode}`)
- **Verified Videos:** `{stats.total_videos}`
- **Structured Courses:** `{stats.total_courses}`
- **Curriculum Tracks:** `{stats.total_tracks}`
- **Canonical Subtopics:** `{stats.total_subtopics}`
- **Community Mentions Analyzed:** `{stats.total_mentions_analyzed}`
- **Positive Recommendations Counted:** `{stats.total_recommendations}`
- **Mention Year Span:** `{stats.year_span_min}–{stats.year_span_max}`

| Track ID | Videos |
|---|---:|
{track_lines}

## YouTube API ToS Compliance

This redistributable bundle (`dataset-open.zip`) intentionally contains **only**:
- `video_id` (11-char YouTube identifier)
- Taxonomy labels (`track_id`, `subtopics`, `format`, `difficulty`, `prerequisites`)
- Structured course membership (`course_id`, `course_order`)
- Community persistence signals (`signal_score`, `distinct_years_mentioned`, `recommendation_count`)
- Concise technical summaries and anonymized practitioner endorsement quotes

It **never** redistributes raw YouTube descriptions, exact view counts, like counts, or subscriber counts. Use the bundled `enrich_youtube.py` script with your own free `YOUTUBE_API_KEY` to hydrate titles, channels, publish years, and durations locally.

## Files Included in `dataset-open.zip`

| File | Purpose |
|---|---|
| `catalog-signal.json` | Array of ToS-safe video signal records (`OpenDatasetVideo` schema) |
| `courses.json` | Structured multi-lecture courses with ordered `video_ids[]` |
| `tracks.json` | 6 core tracks and 67 canonical subtopics with prerequisite edges |
| `enrich_youtube.py` | Standalone Python script to enrich `video_id`s via YouTube Data API v3 |
| `DATA.md` | This documentation |

## Schema: `catalog-signal.json` Item

```json
{{
  "video_id": "kCc8FmEb1nY",
  "track_id": "llms-transformers",
  "subtopics": ["attention-mechanism", "transformer-architecture", "pretraining"],
  "format": "code_along",
  "difficulty": "intermediate",
  "course_id": "karpathy-zero-to-hero",
  "course_order": 7,
  "signal_score": 98.4,
  "distinct_years_mentioned": 4,
  "recommendation_count": 312,
  "prerequisites": ["backpropagation", "pytorch-from-scratch"],
  "summary": "Builds a character-level GPT from scratch in PyTorch...",
  "endorsements": [
    {{
      "source": "hacker_news",
      "year": 2024,
      "quote": "Best single resource for understanding what actually happens inside a Transformer block without hand-waving."
    }}
  ]
}}
```

## Longevity Scoring Methodology

SignalML ranks resources by **multi-year community persistence** rather than YouTube's engagement algorithm:

- **Volume (20 pts):** Log-scaled positive recommendation count
- **Unique Recommenders (20 pts):** Log-scaled distinct anonymized authors
- **Temporal Spread — Months (24 pts):** Log-scaled distinct `(year, month)` buckets
- **Temporal Spread — Years (26 pts):** Distinct calendar years mentioned
- **Source Diversity (10 pts):** Presence across Hacker News, Reddit, and open university registries
- **Anti-Slop Penalties:** Viral single-month spikes (up to −28 pts), clickbait/affiliate regex hits (−22 pts/hit), excessive all-caps titles (−18 pts), and Shorts `< 180s` unless flagged as dense visual math explainers (dropped)

## Quickstart for Developers & AI Agents

```bash
unzip dataset-open.zip -d signalml-data
cd signalml-data
export YOUTUBE_API_KEY="your-free-key"
python enrich_youtube.py --input catalog-signal.json --output catalog-enriched.json
```

Reproduce or extend the full pipeline from source:

```bash
python -m pipeline.run_pipeline --demo-seed
# or with live API keys (GEMINI_API_KEY + YOUTUBE_API_KEY):
python -m pipeline.run_pipeline --stages ingest,filter,classify,export
```

## License

SignalML curation taxonomy, scoring metadata, and helper scripts are released under MIT. Referenced videos remain the property of their respective creators and universities on YouTube.
"""


def assert_no_forbidden_keys(obj: Any, forbidden: tuple[str, ...]) -> None:
    """Recursively guard against leaking ToS-restricted YouTube fields."""
    if isinstance(obj, dict):
        for key, value in obj.items():
            if key in forbidden:
                raise ValueError(f"Forbidden YouTube ToS key detected in open export: {key}")
            assert_no_forbidden_keys(value, forbidden)
    elif isinstance(obj, list):
        for item in obj:
            assert_no_forbidden_keys(item, forbidden)


def run_export(
    db: PipelineDB,
    out_dir: Path = DEFAULT_OUT_DIR,
    mode: str = "demo_seed",
    data_dir: Path = PIPELINE_DATA_DIR,
) -> DatasetStats:
    """Export /public/data/{catalog,courses,tracks,stats}.json, DATA.md, and dataset-open.zip."""
    yt_key = os.getenv("YOUTUBE_API_KEY", "").strip()
    if yt_key and mode != "demo_seed":
        enrich_via_youtube_api(db, yt_key)

    out_dir.mkdir(parents=True, exist_ok=True)
    tracks = [
        Track.model_validate(t)
        for t in json.loads((data_dir / "tracks.json").read_text(encoding="utf-8"))
    ]
    courses = [Course.model_validate(c) for c in db.get_courses()]
    videos_by_id = {v.video_id: v for v in db.get_videos()}
    filter_results = db.get_filter_results(kept_only=True)
    all_mentions = db.get_mentions()

    # Overlay YouTube API metadata if present
    yt_rows = {
        r["video_id"]: r
        for r in db.conn.execute("SELECT * FROM youtube_metadata").fetchall()
    }

    catalog_items: list[CatalogVideo] = []
    open_items: list[OpenDatasetVideo] = []
    for fres in filter_results:
        video = videos_by_id.get(fres.video_id)
        classification = db.get_classification(fres.video_id)
        if not video or not classification:
            continue
        yt = yt_rows.get(fres.video_id)
        title = (yt["title"] if yt and yt["title"] else video.title)
        channel = (yt["channel"] if yt and yt["channel"] else video.channel)
        duration_sec = (yt["duration_sec"] if yt and yt["duration_sec"] else video.duration_sec)
        published_year = (
            yt["published_year"] if yt and yt["published_year"] else video.published_year
        )

        item = CatalogVideo(
            video_id=video.video_id,
            title=title,
            channel=channel,
            duration_sec=duration_sec,
            published_year=published_year,
            track_id=classification.track_id,
            subtopics=classification.subtopics,
            format=classification.format,
            difficulty=classification.difficulty,
            course_id=video.course_id,
            course_order=video.course_order,
            signal_score=fres.signal_score,
            distinct_years_mentioned=max(1, fres.distinct_years_mentioned),
            recommendation_count=max(1, fres.recommendation_count),
            summary=classification.summary,
            prerequisites=classification.prerequisites,
            endorsements=classification.endorsements,
        )
        catalog_items.append(item)
        open_items.append(
            OpenDatasetVideo(
                video_id=item.video_id,
                track_id=item.track_id,
                subtopics=item.subtopics,
                format=item.format,
                difficulty=item.difficulty,
                course_id=item.course_id,
                course_order=item.course_order,
                signal_score=item.signal_score,
                distinct_years_mentioned=item.distinct_years_mentioned,
                recommendation_count=item.recommendation_count,
                prerequisites=item.prerequisites,
                summary=item.summary,
                endorsements=item.endorsements,
            )
        )

    valid_ids = {item.video_id for item in catalog_items}
    clean_courses = [
        c.model_copy(update={"video_ids": [v for v in c.video_ids if v in valid_ids]})
        for c in courses
    ]
    clean_courses = [c for c in clean_courses if c.video_ids]

    years = [m.year for m in all_mentions] or [2024]
    stats = DatasetStats(
        total_videos=len(catalog_items),
        total_courses=len(clean_courses),
        total_tracks=len(tracks),
        total_subtopics=sum(len(t.subtopics) for t in tracks),
        total_mentions_analyzed=len(all_mentions),
        total_recommendations=sum(item.recommendation_count for item in catalog_items),
        year_span_min=min(years),
        year_span_max=max(years),
        mode="demo_seed" if mode == "demo_seed" else "live",
        generated_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        videos_per_track=dict(Counter(item.track_id for item in catalog_items)),
        videos_per_format=dict(Counter(item.format for item in catalog_items)),
        videos_per_difficulty=dict(Counter(item.difficulty for item in catalog_items)),
        sources_breakdown=dict(Counter(m.source for m in all_mentions)),
    )

    # Assert strict ToS safety before writing open bundle
    open_payload = [item.model_dump() for item in open_items]
    assert_no_forbidden_keys(open_payload, FILTER_WEIGHTS.forbidden_open_export_keys)

    data_md = render_data_md(stats)
    (out_dir / "catalog.json").write_text(
        json.dumps([item.model_dump() for item in catalog_items], indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    (out_dir / "courses.json").write_text(
        json.dumps([c.model_dump() for c in clean_courses], indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    (out_dir / "tracks.json").write_text(
        json.dumps([t.model_dump() for t in tracks], indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    (out_dir / "stats.json").write_text(
        json.dumps(stats.model_dump(), indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    (out_dir / "DATA.md").write_text(data_md, encoding="utf-8")

    # Export books.json and papers.json if curated in pipeline/data/
    books_path = data_dir / "books.json"
    papers_path = data_dir / "papers.json"
    books_text = books_path.read_text(encoding="utf-8") if books_path.exists() else "[]"
    papers_text = papers_path.read_text(encoding="utf-8") if papers_path.exists() else "[]"
    (out_dir / "books.json").write_text(books_text, encoding="utf-8")
    (out_dir / "papers.json").write_text(papers_text, encoding="utf-8")

    zip_path = out_dir / "dataset-open.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("catalog-signal.json", json.dumps(open_payload, indent=2, ensure_ascii=False))
        zf.writestr(
            "courses.json",
            json.dumps([c.model_dump() for c in clean_courses], indent=2, ensure_ascii=False),
        )
        zf.writestr(
            "tracks.json",
            json.dumps([t.model_dump() for t in tracks], indent=2, ensure_ascii=False),
        )
        zf.writestr("books.json", books_text)
        zf.writestr("papers.json", papers_text)
        zf.writestr("enrich_youtube.py", ENRICH_SCRIPT_TEMPLATE)
        zf.writestr("DATA.md", data_md)
        zf.writestr(
            "LICENSE-DATA.md",
            "SignalML curation metadata is MIT licensed. YouTube videos remain owned by their creators.\n",
        )

    db.record_run(mode=mode, stages=["export"], stats=stats.model_dump())
    db.commit()
    return stats
