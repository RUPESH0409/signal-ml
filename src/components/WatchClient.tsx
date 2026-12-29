"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  EyeOff,
  GraduationCap,
} from "lucide-react";
import {
  DIFFICULTY_LABELS,
  FORMAT_LABELS,
  formatDuration,
  privacyEmbedUrl,
  SOURCE_LABELS,
  subtopicLabel,
} from "@/lib/format";
import { toggleBookmark, toggleMuteChannel, toggleWatched } from "@/lib/storage";
import type { NotebookCell } from "@/lib/jupyter-parser";
import type { CatalogVideo, Course, OpenBook, ResearchPaper, Track } from "@/lib/types";
import { NotesEditor } from "./NotesEditor";
import { useProfile } from "./ProfileProvider";
import { ResumeTimestampBar } from "./ResumeTimestampBar";
import { SplitWorkbenchLayout } from "./SplitWorkbenchLayout";
import { ThumbnailImg } from "./ThumbnailImg";

interface WatchClientProps {
  video: CatalogVideo;
  track?: Track;
  course?: Course;
  prereqVideos: CatalogVideo[];
  nextUpVideos: CatalogVideo[];
  starterNotebook: { title: string; cells: NotebookCell[] };
  companionBooks: OpenBook[];
  companionPapers: ResearchPaper[];
}

export function WatchClient({
  video,
  track,
  course,
  prereqVideos,
  nextUpVideos,
  starterNotebook,
  companionBooks,
  companionPapers,
}: WatchClientProps) {
  const { profile, updateProfile } = useProfile();
  const [seekSec, setSeekSec] = useState(0);
  const isWatched = Boolean(profile.watched[video.video_id]?.completed);
  const isBookmarked = profile.bookmarks.includes(video.video_id);
  const isMuted = profile.mutedChannels.includes(video.channel);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href="/"
          prefetch={false}
          className="inline-flex items-center gap-1.5 font-mono hover:underline"
          style={{ color: "var(--fg-muted)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Discover
        </Link>

        {course && (
          <Link
            href={`/course/${course.course_id}/`}
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] hover:opacity-90"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface)",
              color: "var(--fg)",
            }}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Part of {course.title} (Lecture {video.course_order})
          </Link>
        )}
      </div>

      <SplitWorkbenchLayout
        videoId={video.video_id}
        notebookTitle={starterNotebook.title}
        starterCells={starterNotebook.cells}
        leftContent={(wbOpen) => (
      <div className={wbOpen ? "flex flex-col gap-4" : "grid grid-cols-1 gap-5 lg:grid-cols-12"}>
        {/* Main distraction-free player + endorsements + notes */}
        <div className={wbOpen ? "space-y-4" : "lg:col-span-8 space-y-4"}>
          <div
            className="relative aspect-video w-full overflow-hidden rounded-md border bg-black"
            style={{ borderColor: "var(--border)" }}
          >
            <iframe
              key={`${video.video_id}-${seekSec}`}
              src={privacyEmbedUrl(video.video_id, seekSec)}
              title={video.title}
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
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              {track && (
                <span
                  className="rounded border px-1.5 py-0.5"
                  style={{
                    borderColor: "var(--border-strong)",
                    backgroundColor: "var(--surface-2)",
                  }}
                >
                  Track {track.order}: {track.short_title}
                </span>
              )}
              <span
                className="tabular rounded border px-1.5 py-0.5 font-semibold"
                style={{ borderColor: "var(--border)" }}
              >
                SIG {video.signal_score.toFixed(1)}
              </span>
              <span style={{ color: "var(--fg-subtle)" }}>
                {DIFFICULTY_LABELS[video.difficulty]} · {FORMAT_LABELS[video.format]}
              </span>
              <span style={{ color: "var(--fg-subtle)" }}>·</span>
              <span className="tabular" style={{ color: "var(--fg-subtle)" }}>
                {video.distinct_years_mentioned} yrs recommended ({video.recommendation_count} recs)
              </span>
            </div>

            <h1 className="text-lg font-semibold tracking-tight leading-snug">
              {video.title}
            </h1>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono text-xs" style={{ color: "var(--fg-muted)" }}>
                {video.channel} · {video.published_year} ·{" "}
                <span className="tabular">{formatDuration(video.duration_sec)}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateProfile(toggleWatched(profile, video))}
                  className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    borderColor: isWatched ? "var(--accent)" : "var(--border-strong)",
                    backgroundColor: isWatched ? "var(--accent-soft)" : "var(--surface-2)",
                    color: isWatched ? "var(--accent)" : "var(--fg)",
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isWatched ? "Watched" : "Mark Watched"}
                </button>

                <button
                  type="button"
                  onClick={() => updateProfile(toggleBookmark(profile, video))}
                  className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    borderColor: isBookmarked ? "var(--fg)" : "var(--border)",
                    backgroundColor: isBookmarked ? "var(--fg)" : "var(--surface-2)",
                    color: isBookmarked ? "var(--bg)" : "var(--fg)",
                  }}
                >
                  <Bookmark
                    className="h-3.5 w-3.5"
                    fill={isBookmarked ? "currentColor" : "none"}
                  />
                  {isBookmarked ? "Saved" : "Bookmark"}
                </button>

                <button
                  type="button"
                  onClick={() => updateProfile(toggleMuteChannel(profile, video.channel))}
                  className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: isMuted ? "var(--danger)" : "var(--border)",
                    backgroundColor: "var(--surface)",
                    color: isMuted ? "var(--danger)" : "var(--fg-muted)",
                  }}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  {isMuted ? "Unmute Channel" : "Not Interested"}
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              {video.summary}
            </p>

            <ResumeTimestampBar
              videoId={video.video_id}
              durationSec={video.duration_sec}
              onSeek={(sec) => setSeekSec(sec)}
            />

            <div className="flex flex-wrap gap-1.5 pt-1">
              {video.subtopics.map((st) => (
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
          </div>

          {/* Community Endorsement Quotes */}
          <section
            className="rounded-md border p-4 space-y-3"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
              Why Practitioners Recommend This
            </h2>
            <div className="space-y-3">
              {video.endorsements.map((end, idx) => (
                <blockquote
                  key={idx}
                  className="border-l-2 pl-3 text-xs leading-relaxed"
                  style={{ borderColor: "var(--border-strong)", color: "var(--fg)" }}
                >
                  &ldquo;{end.quote}&rdquo;
                  <footer className="mt-1 font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                    — {SOURCE_LABELS[end.source]} · {end.year} (anonymized)
                  </footer>
                </blockquote>
              ))}
            </div>
          </section>

          <NotesEditor videoId={video.video_id} />

          {(companionBooks.length > 0 || companionPapers.length > 0) && (
            <section
              className="rounded-md border p-4 space-y-3"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
                  Companion Reading (Books &amp; Papers)
                </h2>
                <Link href="/library/" prefetch={false} className="font-mono text-[10px] hover:underline" style={{ color: "var(--fg-muted)" }}>
                  Browse Library →
                </Link>
              </div>
              <div className="space-y-2 text-xs">
                {companionBooks.map((b) => (
                  <a
                    key={b.book_id}
                    href={b.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded border px-3 py-2 hover:opacity-90"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <div className="font-medium">{b.title}</div>
                    <div className="font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                      Book · {b.authors} · {b.license}
                    </div>
                  </a>
                ))}
                {companionPapers.map((p) => (
                  <a
                    key={p.paper_id}
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded border px-3 py-2 hover:opacity-90"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <div className="font-medium">{p.title}</div>
                    <div className="font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                      arXiv:{p.arxiv_id} · {p.year} · {p.authors}
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right rail: Prerequisites & Graph-based Next-Up (zero engagement bait) */}
        <aside className={wbOpen ? "space-y-4" : "lg:col-span-4 space-y-4"}>
          {video.prerequisites.length > 0 && (
            <section
              className="rounded-md border p-4 space-y-3"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
                Prerequisites
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {video.prerequisites.map((p) => (
                  <span
                    key={p}
                    className="rounded border px-2 py-0.5 font-mono text-[10px]"
                    style={{
                      borderColor: "var(--border-strong)",
                      backgroundColor: "var(--surface-2)",
                    }}
                  >
                    {subtopicLabel(p)}
                  </span>
                ))}
              </div>
              {prereqVideos.length > 0 && (
                <div className="space-y-2 pt-1">
                  {prereqVideos.map((pv) => (
                    <Link
                      key={pv.video_id}
                      href={`/watch/?v=${pv.video_id}`}
                      prefetch={false}
                      className="flex gap-2.5 rounded border p-2 transition-colors hover:opacity-90"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    >
                      <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded bg-black">
                        <ThumbnailImg
                          videoId={pv.video_id}
                          alt={pv.title}
                          useCreatorThumb={profile.showCreatorThumbnails}
                        />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="line-clamp-2 text-[11px] font-medium leading-snug">
                          {pv.title}
                        </div>
                        <div className="font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                          {pv.channel} · {formatDuration(pv.duration_sec)}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          <section
            className="rounded-md border p-4 space-y-3"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)",
            }}
          >
            <div>
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider">
                Next-Up (Curriculum Graph)
              </h2>
              <p className="mt-0.5 text-[10px] font-mono" style={{ color: "var(--fg-subtle)" }}>
                Ranked by course order, unlocked prerequisites, and subtopic overlap.
              </p>
            </div>

            <div className="space-y-2.5">
              {nextUpVideos.map((nv) => (
                <Link
                  key={nv.video_id}
                  href={`/watch/?v=${nv.video_id}`}
                  prefetch={false}
                  className="flex gap-2.5 rounded border p-2 transition-colors hover:opacity-90"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                >
                  <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded bg-black">
                    <ThumbnailImg
                      videoId={nv.video_id}
                      alt={nv.title}
                      useCreatorThumb={profile.showCreatorThumbnails}
                    />
                    <span
                      className="tabular absolute right-1 bottom-1 rounded px-1 py-0.5 font-mono text-[9px]"
                      style={{ backgroundColor: "rgba(9,9,11,0.88)", color: "#f4f4f5" }}
                    >
                      {formatDuration(nv.duration_sec)}
                    </span>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="line-clamp-2 text-[11.5px] font-medium leading-snug">
                      {nv.title}
                    </div>
                    <div className="font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
                      {nv.channel}
                    </div>
                    <div className="font-mono text-[10px] tabular" style={{ color: "var(--fg-muted)" }}>
                      SIG {nv.signal_score.toFixed(1)} · {DIFFICULTY_LABELS[nv.difficulty]}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
        )}
      />
    </div>
  );
}
