# SignalML — Project & Workspace Guide

SignalML is a fast, web-only, account-free video and course discovery platform for Data Science and Artificial Intelligence, inspired by Andrej Karpathy's HackerTube and upgraded with structured curriculum tracks.

## Architecture

- **Frontend (`src/`):** Next.js (App Router) + TypeScript + Tailwind CSS with `output: "export"` and `images: { unoptimized: true }` for zero-backend static hosting (Vercel, Cloudflare Pages, or any static server/VPS).
  - `/` — Instant discovery grid & "For You" personalized feed with fuzzy search, multi-facet filters, and keyboard navigation.
  - `/roadmap` — Interactive prerequisite-ordered curriculum across 6 core tracks with per-track and per-course completion progress bars.
  - `/course/[course_id]` — Multi-lecture playlist player with completion checkboxes and prev/next navigation.
  - `/watch/[video_id]` — Distraction-free privacy player (`youtube-nocookie.com`) with community endorsements, prerequisite & next-up graph recommendations, and Markdown quick notes.
  - `/data` — Open dataset methodology, live stats, schema reference, `DATA.md`, and one-click download of `dataset-open.zip`.
- **Data Pipeline (`pipeline/`):** Python 3.11+ (`httpx`, `pydantic`, `sqlite3`, optional `google-genai`):
  1. `ingest.py` — Multi-source ingestion (`open-index/hacker-news`, Reddit threads/dumps, open course registries, plus `--demo-seed`).
  2. `filter.py` — Longevity Score (multi-user, multi-month, multi-year persistence) and anti-slop / clickbait / Shorts filter.
  3. `classify.py` — Gemini API stance classification (`gemini-decision-2` via `v1beta` Decisions API) and taxonomy/summary/quote extraction (`gemini-helium` via Interactions API structured output), with batched async retries and SQLite cache resume.
  4. `export.py` — Optional YouTube Data API v3 metadata enrichment (`YOUTUBE_API_KEY`) and ToS-safe export to `/public/data/` (`catalog.json`, `courses.json`, `tracks.json`, `stats.json`, `DATA.md`, `dataset-open.zip`).

## Non-Negotiable Constraints

1. **Account-Free Only:** Never add authentication, login/signup flows, user databases, or tracking cookies. All personalization, bookmarks, watch history, muted channels, settings, quick notes, and course progress live strictly in browser `localStorage` with JSON export/import backup.
2. **Anti-Clickbait Default Thumbnails:** Default every video card thumbnail to YouTube's auto-generated 50%-mark middle frame (`https://i.ytimg.com/vi/{video_id}/2.jpg`), falling back to `hqdefault.jpg` only on load error. Creator thumbnail comparison is opt-in and OFF by default.
3. **Privacy Embeds:** Always embed playback via `https://www.youtube-nocookie.com/embed/{video_id}?rel=0&modestbranding=1`.
4. **YouTube API ToS Compliance:** Never store raw YouTube descriptions, exact view counts, or subscriber counts inside the redistributable `dataset-open.zip`. Keep it strictly to `video_id`, community signal, anonymized endorsement quotes, taxonomy labels, prerequisite edges, longevity scores, and an `enrich_youtube.py` script so forkers fetch YouTube metadata with their own key.
5. **No Slop UI & No Fake Videos:** Keep the landing page immediately functional (grid + topic pills above the fold, no marketing hero banners or popups). Every video ID — including `--demo-seed` — must be a real, verified DS/ML/DL/RL/LLM/Agentic AI YouTube video.

## Common Commands (Windows PowerShell)

```powershell
# Run curation pipeline in demo-seed mode
python -m pipeline.run_pipeline --demo-seed

# Run pipeline unit tests & lint
python -m pytest pipeline/tests
python -m ruff check pipeline

# Frontend lint & static build (use npm.cmd if npm.ps1 is blocked by execution policy)
npm.cmd run lint
npm.cmd run build
```
