"""Utility to verify YouTube video IDs via public oEmbed and 2.jpg middle-frame check."""

from __future__ import annotations

import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import httpx


def verify_video(video_id: str, client: httpx.Client) -> dict[str, Any]:
    oembed_url = (
        f"https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={video_id}&format=json"
    )
    thumb_url = f"https://i.ytimg.com/vi/{video_id}/2.jpg"
    try:
        r_oe = client.get(oembed_url)
        if r_oe.status_code != 200:
            return {"video_id": video_id, "ok": False, "reason": f"oembed_{r_oe.status_code}"}
        data = r_oe.json()
        r_th = client.head(thumb_url)
        return {
            "video_id": video_id,
            "ok": True,
            "title": data.get("title", ""),
            "author": data.get("author_name", ""),
            "thumb_2_ok": r_th.status_code == 200,
        }
    except Exception as exc:  # noqa: BLE001
        return {"video_id": video_id, "ok": False, "reason": str(exc)}


def verify_ids(video_ids: list[str], max_workers: int = 12) -> list[dict[str, Any]]:
    results: dict[str, dict[str, Any]] = {}
    with httpx.Client(timeout=12.0, follow_redirects=True) as client:
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            futs = {pool.submit(verify_video, vid, client): vid for vid in video_ids}
            for fut in as_completed(futs):
                res = fut.result()
                results[res["video_id"]] = res
    return [results[vid] for vid in video_ids]


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: python -m pipeline.verify_ids <path-to-seed-videos.json>")
    path = Path(sys.argv[1])
    raw = json.loads(path.read_text(encoding="utf-8"))
    ids = [item["candidate"]["video_id"] if "candidate" in item else item for item in raw]
    results = verify_ids(ids)
    broken = [r for r in results if not r["ok"]]
    no_thumb = [r for r in results if r["ok"] and not r.get("thumb_2_ok")]
    print(f"Verified {len(results)} IDs: {len(results) - len(broken)} OK, {len(broken)} broken, {len(no_thumb)} missing 2.jpg")
    for b in broken:
        print(f"  BROKEN: {b['video_id']} -> {b.get('reason')}")
    if broken:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
