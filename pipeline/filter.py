"""Stage 2: Longevity scoring and anti-slop / clickbait filter."""

from __future__ import annotations

import math
from collections import Counter

from .config import (
    CLICKBAIT_PATTERNS,
    FILTER_WEIGHTS,
    MAX_TITLE_CAPS_RATIO,
    MIN_CAPS_TITLE_ALPHA_LEN,
    SHORTS_MIN_DURATION_SEC,
    FilterWeights,
)
from .db import PipelineDB
from .schemas import FilterResult, RawMention, VideoCandidate


def detect_clickbait_penalties(
    video: VideoCandidate,
    weights: FilterWeights = FILTER_WEIGHTS,
) -> tuple[float, list[str], bool]:
    """Return (penalty_points, penalty_reasons, hard_drop)."""
    penalty = 0.0
    reasons: list[str] = []
    hard_drop = False

    hits = 0
    for pattern in CLICKBAIT_PATTERNS:
        if pattern.search(video.title):
            hits += 1
            reasons.append(f"clickbait:{pattern.pattern[:32]}")

    if hits:
        penalty += hits * weights.clickbait_penalty_per_hit
        if hits >= 2:
            hard_drop = True

    alpha_chars = [ch for ch in video.title if ch.isalpha()]
    if len(alpha_chars) >= MIN_CAPS_TITLE_ALPHA_LEN:
        upper_ratio = sum(1 for ch in alpha_chars if ch.isupper()) / len(alpha_chars)
        if upper_ratio >= MAX_TITLE_CAPS_RATIO:
            penalty += weights.caps_penalty
            reasons.append(f"all_caps:{upper_ratio:.2f}")

    if video.is_shorts_url and not video.is_math_explainer:
        penalty += weights.short_penalty
        reasons.append("shorts_url")
        hard_drop = True
    elif video.duration_sec < SHORTS_MIN_DURATION_SEC and not video.is_math_explainer:
        penalty += weights.short_penalty
        reasons.append(f"short_duration:{video.duration_sec}s")
        hard_drop = True

    return penalty, reasons, hard_drop


def compute_longevity_and_filter(
    video: VideoCandidate,
    mentions: list[RawMention],
    weights: FilterWeights = FILTER_WEIGHTS,
) -> FilterResult:
    """Compute a persistence-weighted Longevity Score [0, 100] and keep/drop decision.

    Rewards videos recommended by multiple distinct users across multiple distinct
    months, years, and sources; penalizes single-month viral spikes, clickbait,
    all-caps hype titles, and non-math Shorts.
    """
    counted = [
        m
        for m in mentions
        if m.stance is None or m.stance == "strong_recommendation"
    ]
    penalty, reasons, hard_drop = detect_clickbait_penalties(video, weights)

    if not counted:
        return FilterResult(
            video_id=video.video_id,
            kept=False,
            signal_score=0.0,
            longevity_raw=0.0,
            distinct_users=0,
            distinct_months=0,
            distinct_years_mentioned=0,
            distinct_sources=0,
            recommendation_count=0,
            spike_ratio=0.0,
            penalties=[*reasons, "no_positive_recommendations"],
        )

    distinct_users = len({m.author_hash for m in counted})
    month_counts = Counter((m.year, m.month) for m in counted)
    distinct_months = len(month_counts)
    distinct_years = len({m.year for m in counted})
    distinct_sources = len({m.source for m in counted})
    rec_count = len(counted)
    spike_ratio = max(month_counts.values()) / rec_count

    vol_norm = min(1.0, math.log1p(rec_count) / math.log1p(120))
    user_norm = min(1.0, math.log1p(distinct_users) / math.log1p(80))
    month_norm = min(1.0, math.log1p(distinct_months) / math.log1p(24))
    year_norm = min(1.0, distinct_years / 5.0)
    source_norm = min(1.0, distinct_sources / 3.0)

    raw_score = (
        vol_norm * weights.volume_weight
        + user_norm * weights.users_weight
        + month_norm * weights.months_weight
        + year_norm * weights.years_weight
        + source_norm * weights.source_diversity_weight
    )

    # Penalize concentrated viral spikes where most mentions land in one month
    if rec_count >= 3 and spike_ratio > 0.40:
        spike_factor = min(1.0, (spike_ratio - 0.30) / 0.70)
        spike_penalty = round(weights.spike_penalty_max * spike_factor, 2)
        penalty += spike_penalty
        reasons.append(f"viral_spike:{spike_ratio:.2f}")

    # Bonus stability floor if recommended across >= 4 distinct years with clean title
    final_score = max(0.0, min(100.0, round(raw_score - penalty, 1)))
    kept = (not hard_drop) and final_score >= weights.drop_threshold

    return FilterResult(
        video_id=video.video_id,
        kept=kept,
        signal_score=final_score,
        longevity_raw=round(raw_score, 2),
        distinct_users=distinct_users,
        distinct_months=distinct_months,
        distinct_years_mentioned=distinct_years,
        distinct_sources=distinct_sources,
        recommendation_count=rec_count,
        spike_ratio=round(spike_ratio, 3),
        penalties=reasons,
    )


def run_filter(db: PipelineDB, weights: FilterWeights = FILTER_WEIGHTS) -> dict[str, int]:
    """Run Stage 2 across all ingested videos and persist filter_results."""
    videos = db.get_videos()
    all_mentions = db.get_mentions()
    mentions_by_video: dict[str, list[RawMention]] = {}
    for mention in all_mentions:
        mentions_by_video.setdefault(mention.video_id, []).append(mention)

    kept_count = 0
    dropped_count = 0
    for video in videos:
        result = compute_longevity_and_filter(
            video,
            mentions_by_video.get(video.video_id, []),
            weights=weights,
        )
        db.save_filter_result(result)
        if result.kept:
            kept_count += 1
        else:
            dropped_count += 1

    db.commit()
    return {
        "videos_evaluated": len(videos),
        "videos_kept": kept_count,
        "videos_dropped": dropped_count,
    }
