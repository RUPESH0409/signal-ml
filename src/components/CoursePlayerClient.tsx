"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  GraduationCap,
} from "lucide-react";
import {
  DIFFICULTY_LABELS,
  formatDuration,
  formatDurationShort,
  privacyEmbedUrl,
  SOURCE_LABELS,
  subtopicLabel,
} from "@/lib/format";
import { toggleWatched } from "@/lib/storage";
import type { NotebookCell } from "@/lib/jupyter-parser";
import type { CatalogVideo, Course } from "@/lib/types";
import { NotesEditor } from "./NotesEditor";
import { useProfile } from "./ProfileProvider";
import { ResumeTimestampBar } from "./ResumeTimestampBar";
import { SplitWorkbenchLayout } from "./SplitWorkbenchLayout";

interface CoursePlayerClientProps {
  course: Course;
  lectures: CatalogVideo[];
  starterNotebooks: Record<string, { title: string; cells: NotebookCell[] }>;
}

export function CoursePlayerClient({
  course,
  lectures,
  starterNotebooks,
}: CoursePlayerClientProps) {
  const { profile, updateProfile } = useProfile();
  const [activeIndex, setActiveIndex] = useState(0);
  const [seekSec, setSeekSec] = useState(0);

  const activeVideo = lectures[activeIndex] ?? lectures[0];
  const completedIds = useMemo(
    () =>
      new Set(
        Object.entries(profile.watched)
          .filter(([, w]) => w.completed)
          .map(([id]) => id),
      ),
    [profile.watched],
  );

  const doneCount = lectures.filter((v) => completedIds.has(v.video_id)).length;
  const pct = lectures.length > 0 ? Math.round((doneCount / lectures.length) * 100) : 0;
  const totalSec = lectures.reduce((acc, v) => acc + v.duration_sec, 0);

  if (!activeVideo) return null;
  const isCurrentDone = completedIds.has(activeVideo.video_id);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href="/roadmap/"
          prefetch={false}
          className="inline-flex items-center gap-1.5 font-mono hover:underline"
          style={{ color: "var(--fg-muted)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Roadmap
        </Link>
        <div className="flex items-center gap-2 font-mono text-[11px]" style={{ color: "var(--fg-subtle)" }}>
          <GraduationCap className="h-3.5 w-3.5" />
          <span>{course.institution_or_creator}</span>
          <span>·</span>
          <span>{DIFFICULTY_LABELS[course.difficulty]}</span>
          <span>·</span>
          <span className="tabular">{formatDurationShort(totalSec)} total</span>
        </div>
      </div>

      <SplitWorkbenchLayout
        videoId={activeVideo.video_id}
        notebookTitle={starterNotebooks[activeVideo.video_id]?.title ?? "SignalML Scratchpad"}
        starterCells={starterNotebooks[activeVideo.video_id]?.cells ?? []}
        leftContent={(wbOpen) => (
      <div className={wbOpen ? "flex flex-col gap-4" : "grid grid-cols-1 gap-4 lg:grid-cols-12"}>
        {/* Main Player */}
        <div className={wbOpen ? "space-y-4" : "lg:col-span-8 space-y-4"}>
          <div
            className="relative aspect-video w-full overflow-hidden rounded-md border bg-black"
            style={{ borderColor: "var(--border)" }}
          >
            <iframe
              key={`${activeVideo.video_id}-${seekSec}`}
              src={privacyEmbedUrl(activeVideo.video_id, seekSec)}
              title={activeVideo.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>

          <div
            className="rounded-md border p-4 space-y-3"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-subtle)" }}>
                  Lecture {activeIndex + 1} of {lectures.length} · {course.title}
                </div>
                <h1 className="text-base font-semibold tracking-tight">{activeVideo.title}</h1>
                <div className="font-mono text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  {activeVideo.channel} · {activeVideo.published_year} ·{" "}
                  <span className="tabular">{formatDuration(activeVideo.duration_sec)}</span> ·{" "}
                  <span className="tabular">SIG {activeVideo.signal_score.toFixed(1)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => updateProfile(toggleWatched(profile, activeVideo))}
                className="inline-flex shrink-0 items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium"
                style={{
                  borderColor: isCurrentDone ? "var(--accent)" : "var(--border-strong)",
                  backgroundColor: isCurrentDone ? "var(--accent-soft)" : "var(--surface-2)",
                  color: isCurrentDone ? "var(--accent)" : "var(--fg)",
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isCurrentDone ? "Completed" : "Mark Complete"}
              </button>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              {activeVideo.summary}
            </p>

            <ResumeTimestampBar
              videoId={activeVideo.video_id}
              durationSec={activeVideo.duration_sec}
              onSeek={(sec) => setSeekSec(sec)}
            />

            <div className="flex flex-wrap gap-1.5">
              {activeVideo.subtopics.map((st) => (
                <span
                  key={st}
                  className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-2)",
                    color: "var(--fg-muted)",
                  }}
                >
                  {subtopicLabel(st)}
                </span>
              ))}
            </div>

            <div
              className="flex items-center justify-between border-t pt-3"
              style={{ borderColor: "var(--border)" }}
            >
              <button
                type="button"
                disabled={activeIndex === 0}
                onClick={() => {
                  setActiveIndex((i) => Math.max(0, i - 1));
                  setSeekSec(0);
                }}
                className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs disabled:opacity-40"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--surface-2)",
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous
              </button>

              <Link
                href={`/watch/?v=${activeVideo.video_id}`}
                prefetch={false}
                className="font-mono text-[11px] hover:underline"
                style={{ color: "var(--fg-muted)" }}
              >
                Open standalone player →
              </Link>

              <button
                type="button"
                disabled={activeIndex >= lectures.length - 1}
                onClick={() => {
                  setActiveIndex((i) => Math.min(lectures.length - 1, i + 1));
                  setSeekSec(0);
                }}
                className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs disabled:opacity-40"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--surface-2)",
                }}
              >
                Next Lecture
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {activeVideo.endorsements.length > 0 && (
            <section
              className="rounded-md border p-4 space-y-2.5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
                Community Endorsements
              </h2>
              {activeVideo.endorsements.map((end, idx) => (
                <blockquote
                  key={idx}
                  className="border-l-2 pl-3 text-xs leading-relaxed"
                  style={{ borderColor: "var(--border-strong)", color: "var(--fg-muted)" }}
                >
                  &ldquo;{end.quote}&rdquo;
                  <footer className="mt-1 font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                    — {SOURCE_LABELS[end.source]} · {end.year}
                  </footer>
                </blockquote>
              ))}
            </section>
          )}

          <NotesEditor videoId={activeVideo.video_id} />
        </div>

        {/* Playlist Sidebar */}
        <aside className={wbOpen ? "space-y-3" : "lg:col-span-4 space-y-3"}>
          <div
            className="sticky top-16 rounded-md border overflow-hidden"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div className="border-b p-4 space-y-2" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-sm font-semibold tracking-tight">{course.title}</h2>
              <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                {course.description}
              </p>
              <div className="space-y-1 pt-1 font-mono text-[10px]">
                <div className="flex justify-between">
                  <span style={{ color: "var(--fg-muted)" }}>Course progress</span>
                  <span className="tabular font-semibold">
                    {doneCount}/{lectures.length} ({pct}%)
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--surface-2)" }}
                >
                  <div
                    className="h-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: "var(--accent)" }}
                  />
                </div>
              </div>
            </div>

            <ul className="max-h-[65vh] divide-y overflow-y-auto" style={{ borderColor: "var(--border)" }}>
              {lectures.map((lec, idx) => {
                const isActive = idx === activeIndex;
                const done = completedIds.has(lec.video_id);
                return (
                  <li
                    key={lec.video_id}
                    style={{
                      backgroundColor: isActive ? "var(--surface-2)" : "transparent",
                      borderColor: "var(--border)",
                    }}
                  >
                    <div className="flex items-start gap-2.5 p-3">
                      <button
                        type="button"
                        onClick={() => updateProfile(toggleWatched(profile, lec))}
                        aria-label={done ? "Mark unwatched" : "Mark watched"}
                        className="mt-0.5 shrink-0"
                        style={{ color: done ? "var(--accent)" : "var(--fg-subtle)" }}
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActiveIndex(idx);
                          setSeekSec(0);
                        }}
                        className="flex-1 text-left space-y-1 min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                          <span>L{idx + 1}</span>
                          <span className="tabular">{formatDuration(lec.duration_sec)}</span>
                        </div>
                        <div className="line-clamp-2 text-xs font-medium leading-snug">
                          {lec.title}
                        </div>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>
        )}
      />
    </div>
  );
}
