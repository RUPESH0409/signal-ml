"""Pydantic v2 data contracts for SignalML pipeline and exported bundles."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

StanceLabel = Literal[
    "strong_recommendation",
    "neutral_citation",
    "critique",
    "off_topic",
]

TrackId = Literal[
    "ds-foundations",
    "supervised-unsupervised-ml",
    "deep-learning",
    "reinforcement-learning",
    "llms-transformers",
    "agentic-ai-systems",
]

VideoFormat = Literal[
    "full_course",
    "university_lecture",
    "code_along",
    "paper_breakdown",
    "conceptual_explainer",
    "talk",
]

DifficultyLevel = Literal["foundations", "intermediate", "research"]

MentionSource = Literal[
    "hacker_news",
    "reddit",
    "course_registry",
    "practitioner_list",
]

YOUTUBE_ID_RE_STR = r"^[A-Za-z0-9_-]{11}$"


class Subtopic(BaseModel):
    id: str
    name: str
    description: str = ""


class Track(BaseModel):
    track_id: TrackId
    order: int
    title: str
    short_title: str
    description: str
    prerequisites: list[TrackId] = Field(default_factory=list)
    subtopics: list[Subtopic]


class Endorsement(BaseModel):
    source: MentionSource
    year: int = Field(ge=2006, le=2030)
    quote: str = Field(min_length=12, max_length=420)


class RawMention(BaseModel):
    mention_id: str
    video_id: str = Field(pattern=YOUTUBE_ID_RE_STR)
    source: MentionSource
    author_hash: str
    text: str
    year: int = Field(ge=2006, le=2030)
    month: int = Field(ge=1, le=12)
    url: str = ""
    is_shorts_url: bool = False
    stance: StanceLabel | None = None
    stance_confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class VideoCandidate(BaseModel):
    video_id: str = Field(pattern=YOUTUBE_ID_RE_STR)
    title: str
    channel: str
    duration_sec: int = Field(ge=1)
    published_year: int = Field(ge=2005, le=2030)
    is_math_explainer: bool = False
    is_shorts_url: bool = False
    course_id: str | None = None
    course_order: int | None = None
    playlist_id: str | None = None


class FilterResult(BaseModel):
    video_id: str = Field(pattern=YOUTUBE_ID_RE_STR)
    kept: bool
    signal_score: float = Field(ge=0.0, le=100.0)
    longevity_raw: float
    distinct_users: int = Field(ge=0)
    distinct_months: int = Field(ge=0)
    distinct_years_mentioned: int = Field(ge=0)
    distinct_sources: int = Field(ge=0)
    recommendation_count: int = Field(ge=0)
    spike_ratio: float = Field(ge=0.0, le=1.0)
    penalties: list[str] = Field(default_factory=list)


class VideoClassification(BaseModel):
    track_id: TrackId
    subtopics: list[str] = Field(min_length=1, max_length=8)
    format: VideoFormat
    difficulty: DifficultyLevel
    prerequisites: list[str] = Field(default_factory=list)
    summary: str = Field(min_length=20, max_length=480)
    endorsements: list[Endorsement] = Field(min_length=1, max_length=3)

    @field_validator("subtopics", "prerequisites")
    @classmethod
    def normalize_slugs(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        seen: set[str] = set()
        for val in values:
            slug = val.strip().lower()
            if slug and slug not in seen:
                seen.add(slug)
                cleaned.append(slug)
        return cleaned


class Course(BaseModel):
    course_id: str
    title: str
    institution_or_creator: str
    track_id: TrackId
    difficulty: DifficultyLevel
    year: int = Field(ge=2005, le=2030)
    description: str
    prerequisites: list[str] = Field(default_factory=list)
    video_ids: list[str] = Field(min_length=1)
    playlist_url: str | None = None


class CatalogVideo(BaseModel):
    """Full app-consumable catalog record exported to /public/data/catalog.json."""

    model_config = ConfigDict(extra="forbid")

    video_id: str = Field(pattern=YOUTUBE_ID_RE_STR)
    title: str
    channel: str
    duration_sec: int = Field(ge=1)
    published_year: int = Field(ge=2005, le=2030)
    track_id: TrackId
    subtopics: list[str] = Field(min_length=1)
    format: VideoFormat
    difficulty: DifficultyLevel
    course_id: str | None = None
    course_order: int | None = None
    signal_score: float = Field(ge=0.0, le=100.0)
    distinct_years_mentioned: int = Field(ge=1)
    recommendation_count: int = Field(ge=1)
    summary: str = Field(min_length=20, max_length=480)
    prerequisites: list[str] = Field(default_factory=list)
    endorsements: list[Endorsement] = Field(min_length=1, max_length=3)


class OpenDatasetVideo(BaseModel):
    """ToS-safe redistributable record inside dataset-open.zip.

    Intentionally excludes raw YouTube descriptions, exact view counts,
    subscriber counts, and mutable YouTube API fields. Forkers enrich metadata
    with their own API key using the bundled enrich_youtube.py script.
    """

    model_config = ConfigDict(extra="forbid")

    video_id: str = Field(pattern=YOUTUBE_ID_RE_STR)
    track_id: TrackId
    subtopics: list[str]
    format: VideoFormat
    difficulty: DifficultyLevel
    course_id: str | None = None
    course_order: int | None = None
    signal_score: float = Field(ge=0.0, le=100.0)
    distinct_years_mentioned: int = Field(ge=1)
    recommendation_count: int = Field(ge=1)
    prerequisites: list[str]
    summary: str
    endorsements: list[Endorsement]


class DatasetStats(BaseModel):
    total_videos: int
    total_courses: int
    total_tracks: int
    total_subtopics: int
    total_mentions_analyzed: int
    total_recommendations: int
    year_span_min: int
    year_span_max: int
    mode: Literal["demo_seed", "live"]
    generated_at: str
    videos_per_track: dict[str, int]
    videos_per_format: dict[str, int]
    videos_per_difficulty: dict[str, int]
    sources_breakdown: dict[str, int]
