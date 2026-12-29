"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import {
  DIFFICULTY_LABELS,
  FORMAT_LABELS,
} from "@/lib/format";
import { computeForYouScore } from "@/lib/ranking";
import { filterByFuzzyQuery } from "@/lib/search";
import { toggleBookmark, toggleWatched } from "@/lib/storage";
import type {
  CatalogVideo,
  Course,
  DifficultyLevel,
  DurationBucket,
  SortOption,
  Track,
  TrackId,
  VideoFormat,
} from "@/lib/types";
import { useProfile } from "./ProfileProvider";
import { VideoCard } from "./VideoCard";

const URL_EVENT = "signalml:url-changed";

function subscribeUrlSearch(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", cb);
  window.addEventListener(URL_EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(URL_EVENT, cb);
  };
}

function getClientUrlSearch(): string {
  return typeof window === "undefined" ? "" : window.location.search;
}

function getServerUrlSearch(): string {
  return "";
}

function setQueryParamsSync(patch: {
  sort?: SortOption | null;
  track?: TrackId | "all" | null;
}): void {
  if (typeof window === "undefined") return;
  const next = new URLSearchParams(window.location.search);
  if (patch.sort !== undefined) {
    if (!patch.sort || patch.sort === "signal_score") next.delete("sort");
    else next.set("sort", patch.sort);
  }
  if (patch.track !== undefined) {
    if (!patch.track || patch.track === "all") next.delete("track");
    else next.set("track", patch.track);
  }
  const qs = next.toString();
  const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
  window.history.replaceState(window.history.state, "", nextUrl);
  window.dispatchEvent(new Event(URL_EVENT));
}

interface DiscoverClientProps {
  catalog: CatalogVideo[];
  tracks: Track[];
  courses: Course[];
}

const DURATION_OPTIONS: Array<{ value: DurationBucket; label: string }> = [
  { value: "all", label: "Any Duration" },
  { value: "short", label: "< 20m" },
  { value: "medium", label: "20–60m" },
  { value: "long", label: "1h+" },
  { value: "course", label: "Full Course" },
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "signal_score", label: "Signal Score" },
  { value: "longevity", label: "Longevity (Years)" },
  { value: "for_you", label: "For You" },
  { value: "newest", label: "Newest" },
];

function matchesDuration(video: CatalogVideo, bucket: DurationBucket): boolean {
  if (bucket === "all") return true;
  if (bucket === "short") return video.duration_sec < 1200;
  if (bucket === "medium") return video.duration_sec >= 1200 && video.duration_sec < 3600;
  if (bucket === "long") return video.duration_sec >= 3600;
  if (bucket === "course") return video.format === "full_course" || Boolean(video.course_id);
  return true;
}

export function DiscoverClient({ catalog, tracks, courses }: DiscoverClientProps) {
  const router = useRouter();
  const urlSearch = useSyncExternalStore(
    subscribeUrlSearch,
    getClientUrlSearch,
    getServerUrlSearch,
  );
  const { profile, updateProfile, settingsOpen, syncOpen, shortcutsOpen } = useProfile();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selectedSubtopic, setSelectedSubtopic] = useState<string>("all");
  const [selectedFormat, setSelectedFormat] = useState<VideoFormat | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel | "all">("all");
  const [selectedDuration, setSelectedDuration] = useState<DurationBucket>("all");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const parsedParams = useMemo(() => new URLSearchParams(urlSearch), [urlSearch]);
  const urlSortParam = parsedParams.get("sort");
  const urlTrackParam = parsedParams.get("track");
  const sortBy: SortOption =
    urlSortParam === "for_you" ||
    urlSortParam === "longevity" ||
    urlSortParam === "newest" ||
    urlSortParam === "signal_score"
      ? urlSortParam
      : "signal_score";
  const selectedTrack: TrackId | "all" =
    urlTrackParam && tracks.some((t) => t.track_id === urlTrackParam)
      ? (urlTrackParam as TrackId)
      : "all";

  const setSortBy = (nextSort: SortOption) => setQueryParamsSync({ sort: nextSort });
  const setSelectedTrack = (nextTrack: TrackId | "all") =>
    setQueryParamsSync({ track: nextTrack });

  const trackMap = useMemo(
    () => new Map(tracks.map((t) => [t.track_id, t])),
    [tracks],
  );

  const availableSubtopics = useMemo(() => {
    if (selectedTrack === "all") {
      return tracks.flatMap((t) => t.subtopics);
    }
    return trackMap.get(selectedTrack)?.subtopics ?? [];
  }, [selectedTrack, trackMap, tracks]);

  const forYouMap = useMemo(() => {
    const map = new Map<string, { score: number; reasons: string[] }>();
    for (const v of catalog) {
      map.set(v.video_id, computeForYouScore(v, profile, catalog));
    }
    return map;
  }, [catalog, profile]);

  const filteredVideos = useMemo(() => {
    let items = catalog.filter((v) => !profile.mutedChannels.includes(v.channel));

    if (selectedTrack !== "all") {
      items = items.filter((v) => v.track_id === selectedTrack);
    }
    if (selectedSubtopic !== "all") {
      items = items.filter((v) => v.subtopics.includes(selectedSubtopic));
    }
    if (selectedFormat !== "all") {
      items = items.filter((v) => v.format === selectedFormat);
    }
    if (selectedDifficulty !== "all") {
      items = items.filter((v) => v.difficulty === selectedDifficulty);
    }
    if (selectedDuration !== "all") {
      items = items.filter((v) => matchesDuration(v, selectedDuration));
    }
    if (bookmarkedOnly) {
      const bmSet = new Set(profile.bookmarks);
      items = items.filter((v) => bmSet.has(v.video_id));
    }
    if (query.trim().length > 0) {
      items = filterByFuzzyQuery(items, query);
    }

    const sorted = [...items];
    if (sortBy === "signal_score") {
      if (query.trim().length === 0) {
        sorted.sort((a, b) => b.signal_score - a.signal_score);
      }
    } else if (sortBy === "longevity") {
      sorted.sort(
        (a, b) =>
          b.distinct_years_mentioned - a.distinct_years_mentioned ||
          b.signal_score - a.signal_score,
      );
    } else if (sortBy === "newest") {
      sorted.sort(
        (a, b) =>
          b.published_year - a.published_year || b.signal_score - a.signal_score,
      );
    } else if (sortBy === "for_you") {
      sorted.sort(
        (a, b) =>
          (forYouMap.get(b.video_id)?.score ?? 0) -
          (forYouMap.get(a.video_id)?.score ?? 0),
      );
    }
    return sorted;
  }, [
    bookmarkedOnly,
    catalog,
    forYouMap,
    profile.bookmarks,
    profile.mutedChannels,
    query,
    selectedDifficulty,
    selectedDuration,
    selectedFormat,
    selectedSubtopic,
    selectedTrack,
    sortBy,
  ]);

  const safeFocusedIndex =
    filteredVideos.length === 0
      ? -1
      : Math.min(Math.max(focusedIndex, 0), filteredVideos.length - 1);

  // Page-specific keyboard shortcuts: / j k Enter b m f
  useEffect(() => {
    const anyModalOpen = settingsOpen || syncOpen || shortcutsOpen;
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen) return;
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "/" && !inEditable) {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
        return;
      }
      if (inEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "j") {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = Math.min(filteredVideos.length - 1, Math.max(0, prev + 1));
          const card = document.querySelector(`[data-video-id="${filteredVideos[next]?.video_id}"]`);
          card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          return next;
        });
      } else if (e.key === "k") {
        e.preventDefault();
        setFocusedIndex((prev) => {
          const next = Math.max(0, prev - 1);
          const card = document.querySelector(`[data-video-id="${filteredVideos[next]?.video_id}"]`);
          card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          return next;
        });
      } else if (e.key === "Enter" && safeFocusedIndex >= 0) {
        const video = filteredVideos[safeFocusedIndex];
        if (video) {
          e.preventDefault();
          router.push(`/watch/?v=${video.video_id}`);
        }
      } else if (e.key === "b" && safeFocusedIndex >= 0) {
        const video = filteredVideos[safeFocusedIndex];
        if (video) {
          e.preventDefault();
          updateProfile(toggleBookmark(profile, video));
        }
      } else if (e.key === "m" && safeFocusedIndex >= 0) {
        const video = filteredVideos[safeFocusedIndex];
        if (video) {
          e.preventDefault();
          updateProfile(toggleWatched(profile, video));
        }
      } else if (e.key === "f") {
        e.preventDefault();
        setQueryParamsSync({ sort: sortBy === "for_you" ? "signal_score" : "for_you" });
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    filteredVideos,
    profile,
    router,
    safeFocusedIndex,
    settingsOpen,
    shortcutsOpen,
    sortBy,
    syncOpen,
    updateProfile,
  ]);

  const hasActiveFilters =
    query.trim() !== "" ||
    selectedTrack !== "all" ||
    selectedSubtopic !== "all" ||
    selectedFormat !== "all" ||
    selectedDifficulty !== "all" ||
    selectedDuration !== "all" ||
    bookmarkedOnly;

  const resetFilters = () => {
    setQuery("");
    setSelectedSubtopic("all");
    setSelectedFormat("all");
    setSelectedDifficulty("all");
    setSelectedDuration("all");
    setBookmarkedOnly(false);
    setFocusedIndex(0);
    setQueryParamsSync({ track: "all" });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-3 space-y-3">
      {/* Compact control rail: Search + Sort + quick metrics (zero marketing hero) */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-2xl">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--fg-subtle)" }}
          />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setFocusedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.blur();
              }
            }}
            placeholder="Search lectures, channels, subtopics, or endorsement quotes..."
            aria-label="Search catalog"
            className="h-9 w-full rounded-md border pl-9 pr-12 text-xs outline-none transition-colors focus:ring-1"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg)",
            }}
          />
          <kbd className="kbd pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">
            /
          </kbd>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setSortBy(sortBy === "for_you" ? "signal_score" : "for_you")}
            className="inline-flex h-8 items-center gap-1.5 rounded border px-2.5 transition-colors"
            style={{
              borderColor: sortBy === "for_you" ? "var(--fg)" : "var(--border)",
              backgroundColor: sortBy === "for_you" ? "var(--fg)" : "var(--surface)",
              color: sortBy === "for_you" ? "var(--bg)" : "var(--fg-muted)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            For You
          </button>

          <button
            type="button"
            onClick={() => setBookmarkedOnly((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1.5 rounded border px-2.5 transition-colors"
            style={{
              borderColor: bookmarkedOnly ? "var(--fg)" : "var(--border)",
              backgroundColor: bookmarkedOnly ? "var(--surface-2)" : "var(--surface)",
              color: bookmarkedOnly ? "var(--fg)" : "var(--fg-muted)",
            }}
          >
            Saved ({profile.bookmarks.length})
          </button>

          <select
            aria-label="Sort videos"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-8 rounded border px-2 font-mono text-[11px] outline-none"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg)",
            }}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Sort: {opt.label}
              </option>
            ))}
          </select>

          <span className="tabular hidden sm:inline px-1" style={{ color: "var(--fg-subtle)" }}>
            {filteredVideos.length} / {catalog.length} videos · {courses.length} courses
          </span>
        </div>
      </div>

      {/* Horizontal Track Pills (immediately visible above the fold) */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => {
            setSelectedTrack("all");
            setSelectedSubtopic("all");
            setFocusedIndex(0);
          }}
          className="shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
          style={{
            borderColor: selectedTrack === "all" ? "var(--fg)" : "var(--border)",
            backgroundColor: selectedTrack === "all" ? "var(--fg)" : "var(--surface)",
            color: selectedTrack === "all" ? "var(--bg)" : "var(--fg-muted)",
          }}
        >
          All Tracks
          <span className="tabular ml-1.5 opacity-65 font-mono text-[10px]">
            {catalog.length}
          </span>
        </button>

        {tracks.map((track) => {
          const active = selectedTrack === track.track_id;
          const count = catalog.filter((v) => v.track_id === track.track_id).length;
          return (
            <button
              key={track.track_id}
              type="button"
              onClick={() => {
                setSelectedTrack(active ? "all" : track.track_id);
                setSelectedSubtopic("all");
                setFocusedIndex(0);
              }}
              className="shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap"
              style={{
                borderColor: active ? "var(--fg)" : "var(--border)",
                backgroundColor: active ? "var(--fg)" : "var(--surface)",
                color: active ? "var(--bg)" : "var(--fg-muted)",
              }}
            >
              <span className="font-mono text-[10px] mr-1 opacity-60">{track.order}.</span>
              {track.short_title}
              <span className="tabular ml-1.5 opacity-65 font-mono text-[10px]">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Multi-facet dense filter strip */}
      <div
        className="flex flex-wrap items-center gap-2 border-y py-2 font-mono text-[11px]"
        style={{ borderColor: "var(--border)" }}
      >
        <span
          className="inline-flex items-center gap-1 pr-1"
          style={{ color: "var(--fg-subtle)" }}
        >
          <SlidersHorizontal className="h-3 w-3" />
          Filter:
        </span>

        <select
          aria-label="Filter by subtopic"
          value={selectedSubtopic}
          onChange={(e) => {
            setSelectedSubtopic(e.target.value);
            setFocusedIndex(0);
          }}
          className="h-7 max-w-[180px] rounded border px-2 text-[11px] outline-none"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
            color: "var(--fg)",
          }}
        >
          <option value="all">Subtopic: All</option>
          {availableSubtopics.map((st) => (
            <option key={st.id} value={st.id}>
              {st.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by format"
          value={selectedFormat}
          onChange={(e) => {
            setSelectedFormat(e.target.value as VideoFormat | "all");
            setFocusedIndex(0);
          }}
          className="h-7 rounded border px-2 text-[11px] outline-none"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
            color: "var(--fg)",
          }}
        >
          <option value="all">Format: All</option>
          {(Object.keys(FORMAT_LABELS) as VideoFormat[]).map((fmt) => (
            <option key={fmt} value={fmt}>
              {FORMAT_LABELS[fmt]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by difficulty"
          value={selectedDifficulty}
          onChange={(e) => {
            setSelectedDifficulty(e.target.value as DifficultyLevel | "all");
            setFocusedIndex(0);
          }}
          className="h-7 rounded border px-2 text-[11px] outline-none"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
            color: "var(--fg)",
          }}
        >
          <option value="all">Difficulty: All</option>
          {(Object.keys(DIFFICULTY_LABELS) as DifficultyLevel[]).map((diff) => (
            <option key={diff} value={diff}>
              {DIFFICULTY_LABELS[diff]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by duration"
          value={selectedDuration}
          onChange={(e) => {
            setSelectedDuration(e.target.value as DurationBucket);
            setFocusedIndex(0);
          }}
          className="h-7 rounded border px-2 text-[11px] outline-none"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
            color: "var(--fg)",
          }}
        >
          {DURATION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex h-7 items-center gap-1 rounded border px-2 transition-colors hover:opacity-90"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-2)",
              color: "var(--fg)",
            }}
          >
            <X className="h-3 w-3" />
            Clear
          </button>
        )}

        <div className="ml-auto hidden xl:flex items-center gap-2 text-[10px]" style={{ color: "var(--fg-subtle)" }}>
          <span>
            <kbd className="kbd mr-1">j</kbd>/<kbd className="kbd mx-1">k</kbd>move
          </span>
          <span>
            <kbd className="kbd mr-1">b</kbd>save
          </span>
          <span>
            <kbd className="kbd mr-1">m</kbd>watched
          </span>
          <span>
            <kbd className="kbd mr-1">?</kbd>help
          </span>
        </div>
      </div>

      {/* Main Content Grid */}
      {filteredVideos.length === 0 ? (
        <div
          className="rounded-md border py-16 text-center space-y-2"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
          }}
        >
          <p className="text-sm font-medium">No matching high-signal videos</p>
          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
            Try clearing a filter or broadening your search term.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 inline-flex items-center rounded border px-3 py-1.5 text-xs font-medium"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-2)",
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <section
          aria-label="Curated video catalog"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {filteredVideos.map((video, idx) => (
            <VideoCard
              key={video.video_id}
              video={video}
              track={trackMap.get(video.track_id)}
              isFocused={idx === safeFocusedIndex}
              forYouReasons={
                sortBy === "for_you" ? forYouMap.get(video.video_id)?.reasons : undefined
              }
              onFocus={() => setFocusedIndex(idx)}
            />
          ))}
        </section>
      )}
    </div>
  );
}
