"""Unit tests for longevity scoring and anti-slop / clickbait filtering."""

from __future__ import annotations

from pipeline.filter import compute_longevity_and_filter
from pipeline.schemas import RawMention, VideoCandidate


def _mention(
    vid: str,
    idx: int,
    year: int,
    month: int,
    source: str = "hacker_news",
    stance: str = "strong_recommendation",
) -> RawMention:
    return RawMention(
        mention_id=f"m-{vid}-{idx}",
        video_id=vid,
        source=source,  # type: ignore[arg-type]
        author_hash=f"user-{idx:04d}",
        text="Great lecture for learning core concepts.",
        year=year,
        month=month,
        stance=stance,  # type: ignore[arg-type]
        stance_confidence=0.95,
    )


def test_persistent_multi_year_outranks_viral_spike() -> None:
    classic = VideoCandidate(
        video_id="kCc8FmEb1nY",
        title="Let's build GPT: from scratch, in code, spelled out.",
        channel="Andrej Karpathy",
        duration_sec=6980,
        published_year=2023,
    )
    viral = VideoCandidate(
        video_id="AAAAAAAAAAA",
        title="Transformer architecture explained clearly",
        channel="Channel X",
        duration_sec=900,
        published_year=2025,
    )

    classic_mentions = [
        _mention("kCc8FmEb1nY", i, 2021 + (i % 5), 1 + (i % 12), "hacker_news" if i % 2 == 0 else "reddit")
        for i in range(25)
    ]
    # 40 mentions crammed into a single month -> viral spike!
    viral_mentions = [_mention("AAAAAAAAAAA", i, 2025, 3, "reddit") for i in range(40)]

    res_classic = compute_longevity_and_filter(classic, classic_mentions)
    res_viral = compute_longevity_and_filter(viral, viral_mentions)

    assert res_classic.kept is True
    assert res_classic.distinct_years_mentioned == 5
    assert res_classic.signal_score > res_viral.signal_score + 20.0
    assert any(p.startswith("viral_spike:") for p in res_viral.penalties)


def test_clickbait_and_affiliate_titles_penalized_or_dropped() -> None:
    spam = VideoCandidate(
        video_id="BBBBBBBBBBB",
        title="I BUILT AN INSANE AI AGENT IN 5 MINS! LINK IN BIO",
        channel="HypeGuru",
        duration_sec=320,
        published_year=2026,
    )
    mentions = [_mention("BBBBBBBBBBB", i, 2024 + (i % 3), 1 + i) for i in range(6)]
    res = compute_longevity_and_filter(spam, mentions)

    assert res.kept is False
    assert any(p.startswith("clickbait:") for p in res.penalties)
    assert any(p.startswith("all_caps:") for p in res.penalties)


def test_shorts_dropped_unless_math_explainer() -> None:
    normal_short = VideoCandidate(
        video_id="CCCCCCCCCCC",
        title="Quick linear algebra tip",
        channel="RandomChannel",
        duration_sec=55,
        published_year=2025,
        is_shorts_url=True,
        is_math_explainer=False,
    )
    math_short = VideoCandidate(
        video_id="DDDDDDDDDDD",
        title="Geometric intuition for eigenvalues in 2 minutes",
        channel="VisualMath",
        duration_sec=120,
        published_year=2025,
        is_shorts_url=False,
        is_math_explainer=True,
    )
    mentions_c = [_mention("CCCCCCCCCCC", i, 2022 + (i % 4), 1 + i) for i in range(10)]
    mentions_d = [_mention("DDDDDDDDDDD", i, 2022 + (i % 4), 1 + i) for i in range(10)]

    res_c = compute_longevity_and_filter(normal_short, mentions_c)
    res_d = compute_longevity_and_filter(math_short, mentions_d)

    assert res_c.kept is False
    assert "shorts_url" in res_c.penalties
    assert res_d.kept is True


def test_neutral_and_critique_mentions_do_not_boost_score() -> None:
    vid = VideoCandidate(
        video_id="EEEEEEEEEEE",
        title="Probability Theory Lecture 1",
        channel="MIT OpenCourseWare",
        duration_sec=3200,
        published_year=2020,
    )
    mentions = [
        _mention("EEEEEEEEEEE", 1, 2024, 1, stance="neutral_citation"),
        _mention("EEEEEEEEEEE", 2, 2024, 2, stance="critique"),
        _mention("EEEEEEEEEEE", 3, 2024, 3, stance="off_topic"),
    ]
    res = compute_longevity_and_filter(vid, mentions)
    assert res.kept is False
    assert res.recommendation_count == 0
