# SignalML Open Signal Dataset (`DATA.md`)

A high-signal, ToS-compliant community recommendation index for Data Science and AI videos, lectures, and structured university courses.

Designed so developers, researchers, and AI agents can inspect, query, fork, or build custom curricula directly from static JSON files with zero backend dependency.

## Dataset Snapshot

- **Generated:** `2026-12-29T18:56:49Z` (`mode: demo_seed`)
- **Verified Videos:** `494`
- **Structured Courses:** `13`
- **Curriculum Tracks:** `6`
- **Canonical Subtopics:** `67`
- **Community Mentions Analyzed:** `12394`
- **Positive Recommendations Counted:** `12394`
- **Mention Year Span:** `2020–2026`

| Track ID | Videos |
|---|---:|
| `agentic-ai-systems` | 49 |
| `deep-learning` | 130 |
| `ds-foundations` | 56 |
| `llms-transformers` | 10 |
| `reinforcement-learning` | 108 |
| `supervised-unsupervised-ml` | 141 |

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
{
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
    {
      "source": "hacker_news",
      "year": 2024,
      "quote": "Best single resource for understanding what actually happens inside a Transformer block without hand-waving."
    }
  ]
}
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
