"""Stage 1: Multi-source ingestion (HF HN, Reddit, course registries, --demo-seed)."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from .config import DOMAIN_KEYWORDS, PIPELINE_DATA_DIR, REDDIT_SUBREDDITS
from .db import PipelineDB, compute_hash
from .schemas import Course, RawMention, VideoCandidate, VideoClassification

YOUTUBE_URL_RE = re.compile(
    r"(?:https?://)?(?:www\.|m\.)?(?:youtube\.com/(?:watch\?v=|shorts/|embed/)|youtu\.be/)"
    r"([A-Za-z0-9_-]{11})"
)
SHORTS_URL_RE = re.compile(r"youtube\.com/shorts/[A-Za-z0-9_-]{11}", re.I)


def extract_youtube_links(text: str) -> list[tuple[str, bool]]:
    """Extract unique (video_id, is_shorts_url) tuples from free text."""
    seen: set[str] = set()
    results: list[tuple[str, bool]] = []
    for match in YOUTUBE_URL_RE.finditer(text or ""):
        video_id = match.group(1)
        if video_id in seen:
            continue
        seen.add(video_id)
        snippet = text[max(0, match.start() - 32) : match.end() + 8]
        results.append((video_id, bool(SHORTS_URL_RE.search(snippet))))
    return results


def is_domain_relevant(text: str) -> bool:
    lowered = (text or "").lower()
    return any(keyword in lowered for keyword in DOMAIN_KEYWORDS)


def anonymize_author(source: str, username: str) -> str:
    return hashlib.sha256(f"{source}:{username}".encode()).hexdigest()[:12]


def _epoch_to_ym(ts: int | float | None) -> tuple[int, int]:
    if not ts:
        return (2024, 1)
    dt = datetime.fromtimestamp(float(ts), tz=timezone.utc)
    return (max(2006, min(2030, dt.year)), dt.month)


def ingest_demo_seed(db: PipelineDB, data_dir: Path = PIPELINE_DATA_DIR) -> dict[str, int]:
    """Load verified real seed courses, videos, mentions, and pre-verified labels."""
    courses_raw = json.loads((data_dir / "seed_courses.json").read_text(encoding="utf-8"))
    videos_raw = json.loads((data_dir / "seed_videos.json").read_text(encoding="utf-8"))
    mentions_raw = json.loads((data_dir / "seed_mentions.json").read_text(encoding="utf-8"))

    for raw_course in courses_raw:
        course = Course.model_validate(raw_course)
        db.upsert_course(course.course_id, course.model_dump())

    for raw_video in videos_raw:
        candidate = VideoCandidate.model_validate(raw_video["candidate"])
        db.upsert_video(candidate)
        if "classification" in raw_video:
            classification = VideoClassification.model_validate(raw_video["classification"])
            input_hash = compute_hash(
                {"video_id": candidate.video_id, "mode": "demo_seed", "title": candidate.title}
            )
            db.save_classification(
                candidate.video_id,
                input_hash=input_hash,
                model="demo-seed-verified",
                classification=classification,
            )

    for raw_mention in mentions_raw:
        mention = RawMention.model_validate(raw_mention)
        db.upsert_mention(mention)

    db.commit()
    return {
        "courses_ingested": len(courses_raw),
        "videos_ingested": len(videos_raw),
        "mentions_ingested": len(mentions_raw),
    }


def fetch_hf_hacker_news_mentions(
    max_rows: int = 400,
    timeout_sec: float = 20.0,
) -> list[RawMention]:
    """Query Hugging Face Datasets Server for open-index/hacker-news rows with YouTube links.

    Uses the public rows API with domain keyword filtering; skips gracefully if offline.
    """
    endpoint = "https://datasets-server.huggingface.co/rows"
    mentions: list[RawMention] = []
    offset = 0
    page_size = 100

    with httpx.Client(timeout=timeout_sec) as client:
        while offset < max_rows:
            resp = client.get(
                endpoint,
                params={
                    "dataset": "open-index/hacker-news",
                    "config": "default",
                    "split": "train",
                    "offset": offset,
                    "length": min(page_size, max_rows - offset),
                },
            )
            if resp.status_code != 200:
                break
            rows = resp.json().get("rows", [])
            if not rows:
                break
            for item in rows:
                row = item.get("row", {})
                text = " ".join(
                    str(row.get(k, "") or "") for k in ("title", "text", "url")
                )
                if not is_domain_relevant(text):
                    continue
                links = extract_youtube_links(text)
                if not links:
                    continue
                year, month = _epoch_to_ym(row.get("time"))
                author = str(row.get("by", "anon"))
                item_id = str(row.get("id", offset))
                for video_id, is_short in links:
                    mentions.append(
                        RawMention(
                            mention_id=f"hn-{item_id}-{video_id}",
                            video_id=video_id,
                            source="hacker_news",
                            author_hash=anonymize_author("hn", author),
                            text=text[:1200],
                            year=year,
                            month=month,
                            url=f"https://news.ycombinator.com/item?id={item_id}",
                            is_shorts_url=is_short,
                        )
                    )
            offset += page_size
    return mentions


def fetch_reddit_mentions(
    subreddits: tuple[str, ...] = REDDIT_SUBREDDITS,
    limit_per_sub: int = 50,
    timeout_sec: float = 20.0,
) -> list[RawMention]:
    """Pull public Reddit search listings for high-signal YouTube links."""
    headers = {"User-Agent": "SignalML-Curator/1.0 (educational dataset builder)"}
    mentions: list[RawMention] = []

    with httpx.Client(timeout=timeout_sec, headers=headers) as client:
        for sub in subreddits:
            resp = client.get(
                f"https://www.reddit.com/r/{sub}/search.json",
                params={
                    "q": "youtube OR youtu.be lecture OR course",
                    "restrict_sr": "1",
                    "sort": "top",
                    "t": "all",
                    "limit": limit_per_sub,
                },
            )
            if resp.status_code != 200:
                continue
            children = resp.json().get("data", {}).get("children", [])
            for child in children:
                post = child.get("data", {})
                combined = f"{post.get('title', '')}\n{post.get('selftext', '')}\n{post.get('url', '')}"
                if not is_domain_relevant(combined):
                    continue
                links = extract_youtube_links(combined)
                if not links:
                    continue
                year, month = _epoch_to_ym(post.get("created_utc"))
                post_id = str(post.get("id", "unknown"))
                author = str(post.get("author", "anon"))
                permalink = f"https://www.reddit.com{post.get('permalink', '')}"
                for video_id, is_short in links:
                    mentions.append(
                        RawMention(
                            mention_id=f"rd-{post_id}-{video_id}",
                            video_id=video_id,
                            source="reddit",
                            author_hash=anonymize_author("reddit", author),
                            text=combined[:1200],
                            year=year,
                            month=month,
                            url=permalink,
                            is_shorts_url=is_short,
                        )
                    )
    return mentions


def parse_reddit_dump(dump_path: Path) -> list[RawMention]:
    """Parse a local NDJSON/JSON Reddit archive dump into RawMention objects."""
    mentions: list[RawMention] = []
    if not dump_path.exists():
        return mentions

    raw_text = dump_path.read_text(encoding="utf-8")
    records: list[dict[str, Any]]
    if dump_path.suffix == ".jsonl" or dump_path.suffix == ".ndjson":
        records = [json.loads(line) for line in raw_text.splitlines() if line.strip()]
    else:
        parsed = json.loads(raw_text)
        records = parsed if isinstance(parsed, list) else parsed.get("items", [])

    for idx, rec in enumerate(records):
        combined = f"{rec.get('title', '')}\n{rec.get('body', '')}\n{rec.get('selftext', '')}\n{rec.get('url', '')}"
        if not is_domain_relevant(combined):
            continue
        links = extract_youtube_links(combined)
        if not links:
            continue
        year, month = _epoch_to_ym(rec.get("created_utc"))
        rec_id = str(rec.get("id", idx))
        author = str(rec.get("author", "anon"))
        for video_id, is_short in links:
            mentions.append(
                RawMention(
                    mention_id=f"rddump-{rec_id}-{video_id}",
                    video_id=video_id,
                    source="reddit",
                    author_hash=anonymize_author("reddit", author),
                    text=combined[:1200],
                    year=year,
                    month=month,
                    url=str(rec.get("permalink", "")),
                    is_shorts_url=is_short,
                )
            )
    return mentions


def ingest_registries(db: PipelineDB, data_dir: Path = PIPELINE_DATA_DIR) -> int:
    """Ingest curated open university/practitioner course registries."""
    registry_path = data_dir / "registries.json"
    if not registry_path.exists():
        return 0
    entries = json.loads(registry_path.read_text(encoding="utf-8"))
    count = 0
    for entry in entries:
        course_id = entry["course_id"]
        for order, vid in enumerate(entry.get("video_ids", []), start=1):
            db.upsert_mention(
                RawMention(
                    mention_id=f"reg-{course_id}-{vid}",
                    video_id=vid,
                    source="course_registry",
                    author_hash=anonymize_author("registry", entry["institution"]),
                    text=f"Listed in open course registry: {entry['title']} ({entry['institution']}).",
                    year=int(entry.get("year", 2024)),
                    month=1,
                    url=entry.get("url", ""),
                )
            )
            count += 1
            _ = order
    db.commit()
    return count


def hydrate_discovered_videos(
    db: PipelineDB,
    video_ids: list[str],
    api_key: str = "",
    timeout_sec: float = 12.0,
) -> int:
    """Ensure every discovered video_id has a row in the `videos` table before filter.py runs.

    Uses YouTube Data API v3 in batches of 50 when `YOUTUBE_API_KEY` is provided,
    otherwise falls back to public YouTube oEmbed (`title`/`channel`) for each ID.
    Never persists raw YouTube descriptions, view counts, or subscriber counts.
    """
    existing = {v.video_id for v in db.get_videos()}
    missing = [vid for vid in dict.fromkeys(video_ids) if vid not in existing]
    if not missing:
        return 0

    iso_re = re.compile(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")
    hydrated = 0

    with httpx.Client(timeout=timeout_sec, follow_redirects=True) as client:
        if api_key:
            for idx in range(0, len(missing), 50):
                batch = missing[idx : idx + 50]
                resp = client.get(
                    "https://www.googleapis.com/youtube/v3/videos",
                    params={
                        "part": "snippet,contentDetails",
                        "id": ",".join(batch),
                        "key": api_key,
                    },
                )
                if resp.status_code != 200:
                    continue
                for item in resp.json().get("items", []):
                    vid = item["id"]
                    snippet = item.get("snippet", {})
                    content_details = item.get("contentDetails", {})
                    m = iso_re.fullmatch(content_details.get("duration", "") or "")
                    dur = (
                        int(m.group(1) or 0) * 3600
                        + int(m.group(2) or 0) * 60
                        + int(m.group(3) or 0)
                        if m
                        else 0
                    )
                    pub_at = snippet.get("publishedAt", "")
                    pub_year = int(pub_at[:4]) if len(pub_at) >= 4 else 2024
                    if dur <= 0:
                        continue
                    db.upsert_video(
                        VideoCandidate(
                            video_id=vid,
                            title=str(snippet.get("title", vid)),
                            channel=str(snippet.get("channelTitle", "Unknown")),
                            duration_sec=dur,
                            published_year=max(2005, min(2030, pub_year)),
                        )
                    )
                    hydrated += 1
        else:
            for vid in missing:
                try:
                    resp = client.get(
                        "https://www.youtube.com/oembed",
                        params={
                            "url": f"https://www.youtube.com/watch?v={vid}",
                            "format": "json",
                        },
                    )
                    if resp.status_code != 200:
                        continue
                    data = resp.json()
                    db.upsert_video(
                        VideoCandidate(
                            video_id=vid,
                            title=str(data.get("title", vid)),
                            channel=str(data.get("author_name", "Unknown")),
                            duration_sec=600,
                            published_year=2024,
                        )
                    )
                    hydrated += 1
                except httpx.HTTPError:
                    continue

    db.commit()
    return hydrated


def run_ingest(
    db: PipelineDB,
    demo_seed: bool = False,
    reddit_dump: Path | None = None,
    hf_max_rows: int = 400,
) -> dict[str, int]:
    """Run Stage 1 ingestion, hydrating missing candidate video rows in live mode."""
    import os

    if demo_seed:
        return ingest_demo_seed(db)

    hn_mentions = fetch_hf_hacker_news_mentions(max_rows=hf_max_rows)
    reddit_mentions = (
        parse_reddit_dump(reddit_dump) if reddit_dump else fetch_reddit_mentions()
    )
    discovered_ids: list[str] = []
    for mention in [*hn_mentions, *reddit_mentions]:
        db.upsert_mention(mention)
        discovered_ids.append(mention.video_id)
    registry_count = ingest_registries(db)
    for mention in db.get_mentions():
        discovered_ids.append(mention.video_id)
    hydrated_count = hydrate_discovered_videos(
        db,
        discovered_ids,
        api_key=os.getenv("YOUTUBE_API_KEY", "").strip(),
    )
    db.commit()
    return {
        "hn_mentions": len(hn_mentions),
        "reddit_mentions": len(reddit_mentions),
        "registry_mentions": registry_count,
        "videos_hydrated": hydrated_count,
    }
