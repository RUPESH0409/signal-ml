"""Pipeline configuration, constants, keywords, and anti-slop rules."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PIPELINE_DIR = ROOT_DIR / "pipeline"
PIPELINE_DATA_DIR = PIPELINE_DIR / "data"
DEFAULT_DB_PATH = PIPELINE_DIR / "signalml.sqlite3"
DEFAULT_OUT_DIR = ROOT_DIR / "public" / "data"

# Current Gemini API defaults (overridable via environment variables)
DEFAULT_GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-helium")
DEFAULT_GEMINI_DECISION_MODEL = os.getenv("GEMINI_DECISION_MODEL", "gemini-decision-2")

DOMAIN_KEYWORDS: tuple[str, ...] = (
    "machine learning",
    "deep learning",
    "data science",
    "neural network",
    "backpropagation",
    "gradient descent",
    "linear algebra",
    "probability",
    "statistics",
    "bayesian",
    "causal inference",
    "xgboost",
    "lightgbm",
    "random forest",
    "svm",
    "pca",
    "umap",
    "clustering",
    "reinforcement learning",
    "q-learning",
    "dqn",
    "ppo",
    "policy gradient",
    "rlhf",
    "grpo",
    "transformer",
    "attention",
    "llm",
    "large language model",
    "tokenization",
    "pretraining",
    "fine-tuning",
    "finetuning",
    "lora",
    "qlora",
    "dpo",
    "quantization",
    "kv cache",
    "diffusion",
    "graph neural",
    "pytorch",
    "jax",
    "rag",
    "retrieval augmented",
    "ai agent",
    "agentic",
    "function calling",
    "react loop",
    "evals",
    "mlops",
    "vllm",
    "stanford cs229",
    "cs231n",
    "cs224n",
    "cs234",
    "cs336",
    "mit 18.06",
    "mit 6.s191",
    "fast.ai",
    "karpathy",
    "3blue1brown",
    "statquest",
    "david silver",
)

REDDIT_SUBREDDITS: tuple[str, ...] = (
    "MachineLearning",
    "datascience",
    "learnmachinelearning",
    "reinforcementlearning",
    "LocalLLaMA",
)

CLICKBAIT_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bi built\b.{0,30}\bin\s+\d+\s*(min|minute|sec|second)", re.I),
    re.compile(r"\b(insane|unbelievable|mind[- ]?blow(n|ing)|secret trick)\b", re.I),
    re.compile(r"\byou won'?t believe\b", re.I),
    re.compile(r"\b(10x|100x)\s+(your|dev|engineer|income|productivity)\b", re.I),
    re.compile(r"\bmake\s+\$[\d,]+.{0,20}\b(ai|chatgpt|week|month)\b", re.I),
    re.compile(r"\b(link in bio|free masterclass|limited spots|discount code)\b", re.I),
    re.compile(r"\b(is dead|kills|destroys|replaces)\b.{0,25}\b(forever|overnight)\b", re.I),
    re.compile(r"\bmoney glitch\b|\bpassive income\b|\bside hustle\b", re.I),
    re.compile(r"\blearn\s+(ml|ai|python|sql)\s+in\s+\d+\s*min", re.I),
    re.compile(r"\bstop learning\b|\bdon'?t learn\b", re.I),
)

SHORTS_MIN_DURATION_SEC = 180
MAX_TITLE_CAPS_RATIO = 0.65
MIN_CAPS_TITLE_ALPHA_LEN = 18

# Longevity scoring weights (sum to 100 max theoretical before penalties)
@dataclass(frozen=True)
class FilterWeights:
    volume_weight: float = 20.0
    users_weight: float = 20.0
    months_weight: float = 24.0
    years_weight: float = 26.0
    source_diversity_weight: float = 10.0
    spike_penalty_max: float = 28.0
    clickbait_penalty_per_hit: float = 22.0
    caps_penalty: float = 18.0
    short_penalty: float = 40.0
    drop_threshold: float = 18.0
    forbidden_open_export_keys: tuple[str, ...] = field(
        default_factory=lambda: (
            "description",
            "youtube_description",
            "view_count",
            "viewCount",
            "subscriber_count",
            "subscriberCount",
            "like_count",
            "likeCount",
            "raw_youtube",
            "views",
            "subscribers",
        )
    )


FILTER_WEIGHTS = FilterWeights()

STANCE_LABELS: tuple[str, ...] = (
    "strong_recommendation",
    "neutral_citation",
    "critique",
    "off_topic",
)

TRACK_IDS: tuple[str, ...] = (
    "ds-foundations",
    "supervised-unsupervised-ml",
    "deep-learning",
    "reinforcement-learning",
    "llms-transformers",
    "agentic-ai-systems",
)

VIDEO_FORMATS: tuple[str, ...] = (
    "full_course",
    "university_lecture",
    "code_along",
    "paper_breakdown",
    "conceptual_explainer",
    "talk",
)

DIFFICULTY_LEVELS: tuple[str, ...] = (
    "foundations",
    "intermediate",
    "research",
)
