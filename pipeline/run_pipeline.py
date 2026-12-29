"""CLI orchestrator for the 4-stage SignalML curation pipeline."""

from __future__ import annotations

import argparse
from pathlib import Path

from .classify import run_classify
from .config import (
    DEFAULT_DB_PATH,
    DEFAULT_GEMINI_DECISION_MODEL,
    DEFAULT_GEMINI_MODEL,
    DEFAULT_OUT_DIR,
)
from .db import PipelineDB
from .export import run_export
from .filter import run_filter
from .ingest import run_ingest


def main() -> None:
    parser = argparse.ArgumentParser(description="Run SignalML curation pipeline.")
    parser.add_argument(
        "--demo-seed",
        action="store_true",
        help="Run end-to-end with verified seed videos (no API keys required).",
    )
    parser.add_argument(
        "--stages",
        default="ingest,filter,classify,export",
        help="Comma-separated stages to execute.",
    )
    parser.add_argument("--db-path", type=Path, default=DEFAULT_DB_PATH)
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--reddit-dump", type=Path, default=None)
    parser.add_argument("--hf-max-rows", type=int, default=400)
    parser.add_argument("--model", default=DEFAULT_GEMINI_MODEL)
    parser.add_argument("--decision-model", default=DEFAULT_GEMINI_DECISION_MODEL)
    parser.add_argument("--concurrency", type=int, default=4)
    args = parser.parse_args()

    stages = [s.strip().lower() for s in args.stages.split(",") if s.strip()]
    mode = "demo_seed" if args.demo_seed else "live"

    with PipelineDB(args.db_path) as db:
        if "ingest" in stages:
            res = run_ingest(
                db,
                demo_seed=args.demo_seed,
                reddit_dump=args.reddit_dump,
                hf_max_rows=args.hf_max_rows,
            )
            print(f"[ingest] {res}")

        if "filter" in stages:
            res = run_filter(db)
            print(f"[filter] {res}")

        if "classify" in stages:
            res = run_classify(
                db,
                demo_seed=args.demo_seed,
                concurrency=args.concurrency,
                model=args.model,
                decision_model=args.decision_model,
            )
            print(f"[classify] {res}")

        if "export" in stages:
            stats = run_export(db, out_dir=args.out_dir, mode=mode)
            print(
                f"[export] {stats.total_videos} videos, {stats.total_courses} courses, "
                f"{stats.total_tracks} tracks, {stats.total_subtopics} subtopics -> {args.out_dir}"
            )


if __name__ == "__main__":
    main()
