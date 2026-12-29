"use client";

import { Download, FileArchive, FileJson, FileText, ShieldCheck } from "lucide-react";
import { DIFFICULTY_LABELS, FORMAT_LABELS, SOURCE_LABELS } from "@/lib/format";
import type { DatasetStats, DifficultyLevel, MentionSource, Track, VideoFormat } from "@/lib/types";

interface DataPageClientProps {
  stats: DatasetStats;
  tracks: Track[];
  dataMarkdown: string;
}

export function DataPageClient({ stats, tracks, dataMarkdown }: DataPageClientProps) {
  const trackMap = new Map(tracks.map((t) => [t.track_id, t.title]));

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 space-y-6">
      <div
        className="flex flex-col gap-4 border-b pb-5 md:flex-row md:items-end md:justify-between"
        style={{ borderColor: "var(--border)" }}
      >
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Open Agent-Ready Signal Dataset</h1>
          <p className="mt-1 text-xs max-w-2xl" style={{ color: "var(--fg-muted)" }}>
            Transparent curation methodology, live index metrics, and ToS-compliant open downloads
            for developers, researchers, and AI agents.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 font-mono text-[11px]">
          <a
            href="/data/dataset-open.zip"
            download
            className="inline-flex items-center gap-1.5 rounded border px-3 py-2 font-medium hover:opacity-90"
            style={{
              backgroundColor: "var(--fg)",
              color: "var(--bg)",
              borderColor: "var(--fg)",
            }}
          >
            <FileArchive className="h-3.5 w-3.5" />
            Download dataset-open.zip
          </a>
          <a
            href="/data/DATA.md"
            download
            className="inline-flex items-center gap-1.5 rounded border px-3 py-2 hover:opacity-90"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface)",
              color: "var(--fg)",
            }}
          >
            <FileText className="h-3.5 w-3.5" />
            DATA.md
          </a>
        </div>
      </div>

      {/* Live Snapshot Metrics */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 font-mono">
        {[
          { label: "Verified Videos", value: stats.total_videos },
          { label: "Courses", value: stats.total_courses },
          { label: "Core Tracks", value: stats.total_tracks },
          { label: "Subtopics", value: stats.total_subtopics },
          { label: "Mentions Analyzed", value: stats.total_mentions_analyzed.toLocaleString() },
          { label: "Year Span", value: `${stats.year_span_min}–${stats.year_span_max}` },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-md border p-3.5"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
              {card.label}
            </div>
            <div className="tabular mt-1 text-lg font-semibold">{card.value}</div>
          </div>
        ))}
      </section>

      {/* ToS Compliance Callout */}
      <section
        className="flex items-start gap-3 rounded-md border p-4"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border-strong)",
        }}
      >
        <ShieldCheck className="h-5 w-5 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
        <div className="space-y-1 text-xs">
          <div className="font-semibold">YouTube API ToS Compliance Guarantee</div>
          <p style={{ color: "var(--fg-muted)" }}>
            The redistributable <code className="font-mono">dataset-open.zip</code> excludes raw
            YouTube descriptions, exact view counts, like counts, and subscriber counts. It ships
            only <code className="font-mono">video_id</code>, community signal scores, anonymized
            quotes, taxonomy labels, prerequisite graphs, and a standalone{" "}
            <code className="font-mono">enrich_youtube.py</code> script so forkers hydrate metadata
            with their own free <code className="font-mono">YOUTUBE_API_KEY</code>.
          </p>
        </div>
      </section>

      {/* Distributions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div
          className="rounded-md border p-4 space-y-2.5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">By Track</h2>
          <div className="space-y-2 font-mono text-[11px]">
            {tracks.map((track) => {
              const count = stats.videos_per_track[track.track_id] ?? 0;
              const pct = Math.round((count / stats.total_videos) * 100);
              return (
                <div key={track.track_id} className="space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="truncate" style={{ color: "var(--fg-muted)" }}>
                      {track.order}. {trackMap.get(track.track_id) ?? track.track_id}
                    </span>
                    <span className="tabular font-medium">{count}</span>
                  </div>
                  <div className="h-1 w-full rounded-full" style={{ backgroundColor: "var(--surface-2)" }}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--fg)" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="rounded-md border p-4 space-y-2.5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">By Format</h2>
          <div className="space-y-2 font-mono text-[11px]">
            {Object.entries(stats.videos_per_format)
              .sort((a, b) => b[1] - a[1])
              .map(([fmt, count]) => {
                const pct = Math.round((count / stats.total_videos) * 100);
                return (
                  <div key={fmt} className="space-y-1">
                    <div className="flex justify-between">
                      <span style={{ color: "var(--fg-muted)" }}>
                        {FORMAT_LABELS[fmt as VideoFormat] ?? fmt}
                      </span>
                      <span className="tabular font-medium">{count}</span>
                    </div>
                    <div className="h-1 w-full rounded-full" style={{ backgroundColor: "var(--surface-2)" }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--fg)" }} />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        <div
          className="rounded-md border p-4 space-y-2.5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
            Difficulty &amp; Sources
          </h2>
          <div className="space-y-2 font-mono text-[11px]">
            {Object.entries(stats.videos_per_difficulty).map(([diff, count]) => (
              <div key={diff} className="flex justify-between">
                <span style={{ color: "var(--fg-muted)" }}>
                  {DIFFICULTY_LABELS[diff as DifficultyLevel] ?? diff}
                </span>
                <span className="tabular font-medium">{count} videos</span>
              </div>
            ))}
            <div className="border-t pt-2 space-y-1.5" style={{ borderColor: "var(--border)" }}>
              {Object.entries(stats.sources_breakdown).map(([src, count]) => (
                <div key={src} className="flex justify-between">
                  <span style={{ color: "var(--fg-subtle)" }}>
                    {SOURCE_LABELS[src as MentionSource] ?? src}
                  </span>
                  <span className="tabular">{count.toLocaleString()} mentions</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Direct static JSON downloads */}
      <section className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 font-mono text-xs">
        {[
          { file: "dataset-open.zip", label: "ToS-Safe Bundle (.zip)" },
          { file: "catalog.json", label: "catalog.json" },
          { file: "courses.json", label: "courses.json" },
          { file: "tracks.json", label: "tracks.json" },
          { file: "books.json", label: "books.json (Open Books)" },
          { file: "papers.json", label: "papers.json (arXiv Papers)" },
        ].map((item) => (
          <a
            key={item.file}
            href={`/data/${item.file}`}
            download
            className="flex items-center justify-between rounded border px-3 py-2.5 hover:opacity-90"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <FileJson className="h-3.5 w-3.5" style={{ color: "var(--fg-muted)" }} />
              {item.label}
            </span>
            <Download className="h-3.5 w-3.5" style={{ color: "var(--fg-subtle)" }} />
          </a>
        ))}
      </section>

      {/* Raw DATA.md reference */}
      <section
        className="rounded-md border overflow-hidden"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-2.5 font-mono text-xs"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-2)" }}
        >
          <span>DATA.md</span>
          <span style={{ color: "var(--fg-subtle)" }}>
            mode: {stats.mode} · {stats.generated_at}
          </span>
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap" style={{ color: "var(--fg-muted)" }}>
          {dataMarkdown}
        </pre>
      </section>
    </div>
  );
}
