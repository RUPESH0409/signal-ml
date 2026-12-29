"use client";

import { useState } from "react";
import { Check, Clock } from "lucide-react";
import { formatDuration } from "@/lib/format";
import { recordWatchTimestamp } from "@/lib/storage";
import { useProfile } from "./ProfileProvider";

function parseTimestamp(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return 0;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const parts = trimmed.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export function ResumeTimestampBar({
  videoId,
  durationSec,
  onSeek,
}: {
  videoId: string;
  durationSec: number;
  onSeek?: (seconds: number) => void;
}) {
  const { profile, updateProfile } = useProfile();
  const savedSec = profile.watched[videoId]?.lastTimestampSec ?? 0;
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const handleSave = () => {
    const parsed = parseTimestamp(draft);
    if (parsed === null) {
      setStatus("Use mm:ss or hh:mm:ss");
      return;
    }
    const clamped = Math.min(Math.max(0, parsed), Math.max(durationSec, parsed));
    updateProfile(recordWatchTimestamp(profile, videoId, clamped));
    setDraft("");
    setStatus(clamped === 0 ? "Cleared" : `Saved ${formatDuration(clamped)}`);
    window.setTimeout(() => setStatus(null), 1600);
  };

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 font-mono text-[11px]"
      style={{
        borderColor: "var(--border)",
        backgroundColor: "var(--bg)",
      }}
    >
      <div className="flex items-center gap-2">
        <Clock className="h-3.5 w-3.5" style={{ color: "var(--fg-subtle)" }} />
        <span style={{ color: "var(--fg-muted)" }}>Resume mark:</span>
        {savedSec > 0 ? (
          <button
            type="button"
            onClick={() => onSeek?.(savedSec)}
            title="Reload embed at saved timestamp"
            className="tabular rounded border px-1.5 py-0.5 font-semibold hover:opacity-90"
            style={{
              borderColor: "var(--accent)",
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {formatDuration(savedSec)} ↗
          </button>
        ) : (
          <span style={{ color: "var(--fg-subtle)" }}>None</span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSave();
            }
          }}
          placeholder="mm:ss"
          aria-label="Save resume timestamp"
          className="h-7 w-20 rounded border px-2 font-mono text-[11px] outline-none"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
            color: "var(--fg)",
          }}
        />
        <button
          type="button"
          onClick={handleSave}
          className="h-7 rounded border px-2 font-mono text-[10px] hover:opacity-90"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--surface-2)",
            color: "var(--fg)",
          }}
        >
          Save
        </button>
        {status && (
          <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: "var(--accent)" }}>
            <Check className="h-3 w-3" />
            {status}
          </span>
        )}
      </div>
    </div>
  );
}
