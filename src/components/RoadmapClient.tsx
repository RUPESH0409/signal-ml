"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, CheckCircle2, Circle, GraduationCap, Play } from "lucide-react";
import {
  DIFFICULTY_LABELS,
  formatDurationShort,
} from "@/lib/format";
import { toggleWatched } from "@/lib/storage";
import type { CatalogVideo, Course, Track } from "@/lib/types";
import { useProfile } from "./ProfileProvider";

interface RoadmapClientProps {
  tracks: Track[];
  courses: Course[];
  catalog: CatalogVideo[];
}

export function RoadmapClient({ tracks, courses, catalog }: RoadmapClientProps) {
  const { profile, updateProfile } = useProfile();

  const videoMap = useMemo(
    () => new Map(catalog.map((v) => [v.video_id, v])),
    [catalog],
  );
  const trackMap = useMemo(
    () => new Map(tracks.map((t) => [t.track_id, t])),
    [tracks],
  );

  const completedIds = useMemo(
    () =>
      new Set(
        Object.entries(profile.watched)
          .filter(([, w]) => w.completed)
          .map(([id]) => id),
      ),
    [profile.watched],
  );

  const totalCompleted = catalog.filter((v) => completedIds.has(v.video_id)).length;
  const overallPct = catalog.length > 0 ? Math.round((totalCompleted / catalog.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 space-y-6">
      <div
        className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: "var(--border)" }}
      >
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Curriculum Roadmap</h1>
          <p className="mt-1 text-xs max-w-2xl" style={{ color: "var(--fg-muted)" }}>
            Six prerequisite-ordered tracks spanning Data Science Foundations to Agentic AI &amp;
            ML Systems. Completion state lives strictly in browser localStorage.
          </p>
        </div>

        <div className="min-w-[220px] space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between">
            <span style={{ color: "var(--fg-muted)" }}>Overall Progress</span>
            <span className="tabular font-semibold">
              {totalCompleted}/{catalog.length} ({overallPct}%)
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: "var(--surface-2)" }}
          >
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${overallPct}%`, backgroundColor: "var(--accent)" }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {tracks.map((track) => {
          const trackVideos = catalog.filter((v) => v.track_id === track.track_id);
          const trackCourses = courses.filter((c) => c.track_id === track.track_id);
          const standalone = trackVideos
            .filter((v) => !v.course_id)
            .sort((a, b) => {
              const order = { foundations: 0, intermediate: 1, research: 2 };
              return order[a.difficulty] - order[b.difficulty] || b.signal_score - a.signal_score;
            });

          const doneCount = trackVideos.filter((v) => completedIds.has(v.video_id)).length;
          const pct = trackVideos.length > 0 ? Math.round((doneCount / trackVideos.length) * 100) : 0;
          const totalSec = trackVideos.reduce((acc, v) => acc + v.duration_sec, 0);
          const nextVideo =
            trackVideos.find((v) => !completedIds.has(v.video_id)) ?? trackVideos[0];

          return (
            <section
              key={track.track_id}
              data-track-id={track.track_id}
              className="rounded-md border p-5 space-y-4"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span
                      className="rounded border px-1.5 py-0.5 font-semibold"
                      style={{
                        borderColor: "var(--border-strong)",
                        backgroundColor: "var(--surface-2)",
                      }}
                    >
                      TRACK {track.order}
                    </span>
                    <span style={{ color: "var(--fg-subtle)" }}>
                      {track.subtopics.length} subtopics · {trackVideos.length} videos ·{" "}
                      {formatDurationShort(totalSec)}
                    </span>
                    {track.prerequisites.length > 0 && (
                      <span style={{ color: "var(--fg-subtle)" }}>
                        · Prereq:{" "}
                        {track.prerequisites
                          .map((p) => trackMap.get(p)?.short_title ?? p)
                          .join(", ")}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-semibold tracking-tight">{track.title}</h2>
                  <p className="text-xs max-w-3xl" style={{ color: "var(--fg-muted)" }}>
                    {track.description}
                  </p>
                </div>

                <div className="flex flex-col gap-2 min-w-[220px]">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span style={{ color: "var(--fg-muted)" }}>Completed</span>
                    <span className="tabular font-semibold" data-track-progress={track.track_id}>
                      {doneCount}/{trackVideos.length} ({pct}%)
                    </span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--surface-2)" }}
                  >
                    <div
                      className="h-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: "var(--accent)" }}
                    />
                  </div>
                  {nextVideo && (
                    <Link
                      href={`/watch/?v=${nextVideo.video_id}`}
                      prefetch={false}
                      className="inline-flex items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 font-mono text-[11px] hover:opacity-90"
                      style={{
                        borderColor: "var(--border-strong)",
                        backgroundColor: "var(--surface-2)",
                        color: "var(--fg)",
                      }}
                    >
                      <Play className="h-3 w-3" />
                      {doneCount > 0 ? "Continue track" : "Start track"}
                    </Link>
                  )}
                </div>
              </div>

              {/* Structured Courses inside this track */}
              {trackCourses.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3
                    className="font-mono text-[10px] uppercase tracking-wider"
                    style={{ color: "var(--fg-subtle)" }}
                  >
                    Structured Courses ({trackCourses.length})
                  </h3>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {trackCourses.map((course) => {
                      const cDone = course.video_ids.filter((id) => completedIds.has(id)).length;
                      const cPct = Math.round((cDone / course.video_ids.length) * 100);
                      const cSec = course.video_ids.reduce(
                        (acc, id) => acc + (videoMap.get(id)?.duration_sec ?? 0),
                        0,
                      );
                      return (
                        <Link
                          key={course.course_id}
                          href={`/course/${course.course_id}/`}
                          prefetch={false}
                          className="group flex flex-col gap-2 rounded border p-3.5 transition-colors hover:opacity-95"
                          style={{
                            borderColor: "var(--border)",
                            backgroundColor: "var(--bg)",
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-mono text-[10px]" style={{ color: "var(--fg-muted)" }}>
                              <GraduationCap className="h-3.5 w-3.5" />
                              <span>{course.institution_or_creator}</span>
                            </div>
                            <span className="tabular font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                              {DIFFICULTY_LABELS[course.difficulty]} · {formatDurationShort(cSec)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold group-hover:underline underline-offset-2">
                              {course.title}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                          <p className="line-clamp-2 text-[11px]" style={{ color: "var(--fg-subtle)" }}>
                            {course.description}
                          </p>
                          <div className="mt-auto space-y-1 pt-1">
                            <div className="flex justify-between font-mono text-[10px]" style={{ color: "var(--fg-muted)" }}>
                              <span>{course.video_ids.length} lectures</span>
                              <span className="tabular">
                                {cDone}/{course.video_ids.length} ({cPct}%)
                              </span>
                            </div>
                            <div
                              className="h-1 w-full overflow-hidden rounded-full"
                              style={{ backgroundColor: "var(--surface-2)" }}
                            >
                              <div
                                className="h-full transition-all"
                                style={{ width: `${cPct}%`, backgroundColor: "var(--accent)" }}
                              />
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Standalone essential videos in prerequisite/difficulty order */}
              {standalone.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3
                    className="font-mono text-[10px] uppercase tracking-wider"
                    style={{ color: "var(--fg-subtle)" }}
                  >
                    Essential Standalone Lectures &amp; Paper Breakdowns ({standalone.length})
                  </h3>
                  <div
                    className="divide-y rounded border"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  >
                    {standalone.map((video) => {
                      const done = completedIds.has(video.video_id);
                      return (
                        <div
                          key={video.video_id}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => updateProfile(toggleWatched(profile, video))}
                              aria-label={done ? "Mark unwatched" : "Mark watched"}
                              style={{ color: done ? "var(--accent)" : "var(--fg-subtle)" }}
                              className="shrink-0"
                            >
                              {done ? (
                                <CheckCircle2 className="h-4 w-4" />
                              ) : (
                                <Circle className="h-4 w-4" />
                              )}
                            </button>
                            <Link
                              href={`/watch/?v=${video.video_id}`}
                              prefetch={false}
                              className={`truncate font-medium hover:underline underline-offset-2 ${
                                done ? "opacity-60 line-through" : ""
                              }`}
                            >
                              {video.title}
                            </Link>
                          </div>
                          <div className="hidden sm:flex items-center gap-3 shrink-0 font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                            <span>{video.channel}</span>
                            <span className="tabular">{formatDurationShort(video.duration_sec)}</span>
                            <span className="tabular w-12 text-right">{DIFFICULTY_LABELS[video.difficulty]}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
