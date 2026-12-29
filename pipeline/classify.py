"""Stage 3: Gemini API stance, taxonomy, and difficulty classifier with SQLite cache.

Uses the current `google-genai` SDK (>= 3.8.0):
- Stance classification: `gemini-decision-2` via `v1beta` Decisions API (`client.decisions.create`)
- Taxonomy / summary / quotes: `gemini-helium` via Interactions API (`client.interactions.create`)
  with Pydantic JSON schema `response_format`.
In `--demo-seed` mode, pre-verified classifications already cached in SQLite are reused
with zero API calls.
"""

from __future__ import annotations

import asyncio
import json
import os
from typing import Any

from .config import (
    DEFAULT_GEMINI_DECISION_MODEL,
    DEFAULT_GEMINI_MODEL,
    PIPELINE_DATA_DIR,
)
from .db import PipelineDB, compute_hash
from .schemas import RawMention, StanceLabel, VideoCandidate, VideoClassification

STANCE_CRITERIA: dict[str, str] = {
    "strong_recommendation": "The commenter explicitly recommends, praises, or endorses watching this video/course to learn the topic.",
    "neutral_citation": "The commenter links or mentions the video merely as a reference without clear endorsement or criticism.",
    "critique": "The commenter criticizes the video as outdated, inaccurate, superficial, or not worth watching.",
    "off_topic": "The comment is unrelated to evaluating or learning from the video.",
}


def _load_taxonomy_prompt_context() -> str:
    tracks = json.loads((PIPELINE_DATA_DIR / "tracks.json").read_text(encoding="utf-8"))
    lines = ["Valid tracks and subtopics:"]
    for track in tracks:
        slugs = ", ".join(s["id"] for s in track["subtopics"])
        lines.append(f"- {track['track_id']} ({track['title']}): {slugs}")
    return "\n".join(lines)


async def _with_retries(coro_fn: Any, attempts: int = 3, base_delay: float = 1.5) -> Any:
    last_err: Exception | None = None
    for attempt in range(attempts):
        try:
            return await coro_fn()
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt + 1 < attempts:
                await asyncio.sleep(base_delay * (2**attempt))
    assert last_err is not None
    raise last_err


async def classify_mention_stance(
    client: Any,
    mention: RawMention,
    decision_model: str = DEFAULT_GEMINI_DECISION_MODEL,
) -> tuple[StanceLabel, float]:
    """Classify a single community mention stance with calibrated confidence."""

    async def _call() -> tuple[StanceLabel, float]:
        result = await asyncio.to_thread(
            client.decisions.create,
            model=f"models/{decision_model}"
            if not decision_model.startswith("models/")
            else decision_model,
            input=f"Source: {mention.source} ({mention.year})\nComment: {mention.text}",
            questions={
                "stance": {
                    "type": "choice",
                    "instructions": "Classify the commenter's stance toward the linked YouTube DS/AI video.",
                    "criteria": STANCE_CRITERIA,
                }
            },
        )
        answer = result.answers["stance"]
        return (answer.choice, float(answer.confidence))

    return await _with_retries(_call)


async def classify_video_metadata(
    client: Any,
    video: VideoCandidate,
    positive_mentions: list[RawMention],
    taxonomy_context: str,
    model: str = DEFAULT_GEMINI_MODEL,
) -> VideoClassification:
    """Assign track, subtopics, format, difficulty, prerequisites, summary, and quotes."""
    snippets = "\n".join(
        f"- [{m.source}, {m.year}] {m.text[:350]}" for m in positive_mentions[:12]
    )
    prompt = (
        f"You are curating SignalML, a high-signal Data Science & AI lecture index.\n"
        f"{taxonomy_context}\n\n"
        f"Video title: {video.title}\n"
        f"Channel: {video.channel}\n"
        f"Duration (sec): {video.duration_sec}\n"
        f"Published year: {video.published_year}\n\n"
        f"Community recommendation snippets:\n{snippets}\n\n"
        f"Return a JSON object matching the schema: pick the best single track_id, "
        f"2-5 exact subtopic slugs, format, difficulty, 0-4 prerequisite slugs, "
        f"a crisp 2-sentence technical summary (zero hype/fluff), and 1-3 anonymized "
        f"endorsement quotes explaining WHY practitioners recommend it."
    )

    async def _call() -> VideoClassification:
        interaction = await asyncio.to_thread(
            client.interactions.create,
            model=model,
            input=prompt,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": VideoClassification.model_json_schema(),
            },
        )
        return VideoClassification.model_validate_json(interaction.output_text)

    return await _with_retries(_call)


async def _run_live_classification(
    db: PipelineDB,
    concurrency: int = 4,
    model: str = DEFAULT_GEMINI_MODEL,
    decision_model: str = DEFAULT_GEMINI_DECISION_MODEL,
) -> dict[str, int]:
    from google import genai  # lazy import so offline --demo-seed works without SDK

    client = genai.Client(http_options={"api_version": "v1beta"})
    semaphore = asyncio.Semaphore(concurrency)
    taxonomy_context = _load_taxonomy_prompt_context()

    # 1. Classify unlabeled mention stances via Gemini Decisions API
    unlabeled = [m for m in db.get_mentions() if m.stance is None]
    stance_updated = 0

    async def _handle_mention(m: RawMention) -> None:
        nonlocal stance_updated
        async with semaphore:
            stance, conf = await classify_mention_stance(client, m, decision_model)
            db.update_mention_stance(m.mention_id, stance, conf)
            stance_updated += 1

    if unlabeled:
        await asyncio.gather(*(_handle_mention(m) for m in unlabeled))
        db.commit()

    # 2. Classify each video using cached SQLite key so interrupted runs resume cleanly
    videos = db.get_videos()
    all_mentions = db.get_mentions()
    mentions_by_video: dict[str, list[RawMention]] = {}
    for mention in all_mentions:
        mentions_by_video.setdefault(mention.video_id, []).append(mention)

    classified = 0
    cache_hits = 0

    async def _handle_video(video: VideoCandidate) -> None:
        nonlocal classified, cache_hits
        pos = [
            m
            for m in mentions_by_video.get(video.video_id, [])
            if m.stance in (None, "strong_recommendation")
        ]
        if not pos:
            return
        input_hash = compute_hash(
            {
                "video_id": video.video_id,
                "title": video.title,
                "model": model,
                "mention_ids": [m.mention_id for m in pos[:12]],
            }
        )
        if db.get_cached_classification(video.video_id, input_hash):
            cache_hits += 1
            return
        async with semaphore:
            result = await classify_video_metadata(
                client, video, pos, taxonomy_context, model=model
            )
            db.save_classification(video.video_id, input_hash, model, result)
            classified += 1

    await asyncio.gather(*(_handle_video(v) for v in videos))
    db.commit()
    return {
        "mentions_classified": stance_updated,
        "videos_classified": classified,
        "cache_hits": cache_hits,
    }


def run_classify(
    db: PipelineDB,
    demo_seed: bool = False,
    concurrency: int = 4,
    model: str = DEFAULT_GEMINI_MODEL,
    decision_model: str = DEFAULT_GEMINI_DECISION_MODEL,
) -> dict[str, int]:
    """Run Stage 3 classification, reusing SQLite cache when available."""
    if demo_seed:
        total = sum(1 for v in db.get_videos() if db.get_classification(v.video_id))
        return {"mentions_classified": 0, "videos_classified": 0, "cache_hits": total}

    if not os.getenv("GEMINI_API_KEY") and not os.getenv("GOOGLE_API_KEY"):
        raise RuntimeError(
            "GEMINI_API_KEY is required for live classification. Use --demo-seed for offline mode."
        )

    return asyncio.run(
        _run_live_classification(
            db,
            concurrency=concurrency,
            model=model,
            decision_model=decision_model,
        )
    )
