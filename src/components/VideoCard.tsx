"use client";

import Link from "next/link";
import { Bookmark, CheckCircle2, GraduationCap } from "lucide-react";
import {
  DIFFICULTY_LABELS,
  FORMAT_LABELS,
  formatDuration,
} from "@/lib/format";
import { toggleBookmark, toggleWatched } from "@/lib/storage";
import type { CatalogVideo, Track } from "@/lib/types";
import { useProfile } from "./ProfileProvider";
import { ThumbnailImg } from "./ThumbnailImg";

interface VideoCardProps {
  video: CatalogVideo;
  track?: Track;
  isFocused?: boolean;
  forYouReasons?: string[];
  onFocus?: () => void;
}

export function VideoCard({
  video,
  track,
  isFocused = false,
  forYouReasons,
  onFocus,
}: VideoCardProps) {
  const { profile, updateProfile } = useProfile();
  const isWatched = Boolean(profile.watched[video.video_id]?.completed);
  const resumeSec = profile.watched[video.video_id]?.lastTimestampSec ?? 0;
  const isBookmarked = profile.bookmarks.includes(video.video_id);

  return (
    <article
      onMouseEnter={onFocus}
      data-video-id={video.video_id}
      className={`group flex flex-col overflow-hidden rounded-md border transition-colors ${
        isFocused ? "card-focused" : ""
      }`}
      style={{
        backgroundColor: "var(--surface)",
        borderColor: isFocused ? "var(--fg)" : "var(--border)",
      }}
    >
      <Link
        href={`/watch/?v=${video.video_id}`}
        prefetch={false}
        className="relative aspect-video w-full overflow-hidden border-b block"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "#000",
        }}
      >
        <ThumbnailImg
          videoId={video.video_id}
          alt={video.title}
          useCreatorThumb={profile.showCreatorThumbnails}
          className={`transition-opacity duration-200 ${isWatched ? "opacity-60" : "opacity-95 group-hover:opacity-100"}`}
        />

        {/* Top-left Signal Score pill */}
        <span
          className="tabular absolute top-2 left-2 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold backdrop-blur-sm"
          style={{
            backgroundColor: "rgba(9, 9, 11, 0.82)",
            borderColor: "rgba(255, 255, 255, 0.16)",
            color: "#f4f4f5",
          }}
        >
          SIG {video.signal_score.toFixed(1)}
        </span>

        {/* Top-right watched / resume badge */}
        {isWatched ? (
          <span
            className="absolute top-2 right-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium"
            style={{
              backgroundColor: "rgba(9, 9, 11, 0.85)",
              color: "#22c55e",
            }}
          >
            <CheckCircle2 className="h-3 w-3" />
            Watched
          </span>
        ) : (
          resumeSec > 0 && (
            <span
              className="tabular absolute top-2 right-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px]"
              style={{
                backgroundColor: "rgba(9, 9, 11, 0.85)",
                color: "#f4f4f5",
              }}
            >
              @ {formatDuration(resumeSec)}
            </span>
          )
        )}

        {/* Bottom-right duration */}
        <span
          className="tabular absolute right-2 bottom-2 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium"
          style={{
            backgroundColor: "rgba(9, 9, 11, 0.88)",
            color: "#f4f4f5",
          }}
        >
          {formatDuration(video.duration_sec)}
        </span>

        {/* Bottom-left course badge */}
        {video.course_id && video.course_order != null && (
          <span
            className="tabular absolute left-2 bottom-2 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: "rgba(9, 9, 11, 0.85)",
              color: "#e4e4e7",
            }}
          >
            <GraduationCap className="h-3 w-3" />
            L{video.course_order}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3 gap-2">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/watch/?v=${video.video_id}`}
            prefetch={false}
            className="line-clamp-2 text-[13px] font-medium leading-snug hover:underline underline-offset-2"
          >
            {video.title}
          </Link>
        </div>

        <div
          className="flex items-center justify-between gap-2 font-mono text-[11px]"
          style={{ color: "var(--fg-muted)" }}
        >
          <span className="truncate">{video.channel}</span>
          <span className="tabular shrink-0">{video.published_year}</span>
        </div>

        <p
          className="line-clamp-2 text-[11.5px] leading-relaxed"
          style={{ color: "var(--fg-subtle)" }}
        >
          {video.summary}
        </p>

        {/* For You reason chip */}
        {forYouReasons && forYouReasons.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {forYouReasons.slice(0, 2).map((r) => (
              <span
                key={r}
                className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  borderColor: r === "Completed" ? "var(--accent)" : "var(--border-strong)",
                  color: r === "Completed" ? "var(--accent)" : "var(--fg-muted)",
                  backgroundColor: "var(--surface-2)",
                }}
              >
                {r}
              </span>
            ))}
          </div>
        )}

        <div
          className="mt-auto flex items-center justify-between gap-2 border-t pt-2.5"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex min-w-0 items-center gap-1 font-mono text-[10px] whitespace-nowrap overflow-hidden">
            {track && (
              <span
                className="shrink-0 rounded border px-1.5 py-0.5"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--fg-muted)",
                  backgroundColor: "var(--surface-2)",
                }}
              >
                {track.short_title}
              </span>
            )}
            <span className="truncate" style={{ color: "var(--fg-subtle)" }}>
              {DIFFICULTY_LABELS[video.difficulty]}
            </span>
            <span className="shrink-0" style={{ color: "var(--fg-subtle)" }}>·</span>
            <span className="truncate" style={{ color: "var(--fg-subtle)" }}>
              {FORMAT_LABELS[video.format]}
            </span>
            <span className="shrink-0" style={{ color: "var(--fg-subtle)" }}>·</span>
            <span className="tabular shrink-0" style={{ color: "var(--fg-muted)" }}>
              {video.distinct_years_mentioned}y
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updateProfile(toggleWatched(profile, video))}
              title={isWatched ? "Mark unwatched (m)" : "Mark watched (m)"}
              aria-label={isWatched ? "Mark unwatched" : "Mark watched"}
              className="rounded p-1 transition-colors hover:opacity-100"
              style={{
                color: isWatched ? "var(--accent)" : "var(--fg-subtle)",
                backgroundColor: isWatched ? "var(--accent-soft)" : "transparent",
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateProfile(toggleBookmark(profile, video))}
              title={isBookmarked ? "Remove bookmark (b)" : "Bookmark (b)"}
              aria-label={isBookmarked ? "Remove bookmark" : "Bookmark"}
              className="rounded p-1 transition-colors hover:opacity-100"
              style={{
                color: isBookmarked ? "var(--fg)" : "var(--fg-subtle)",
                backgroundColor: isBookmarked ? "var(--surface-2)" : "transparent",
              }}
            >
              <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? "currentColor" : "none"} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
