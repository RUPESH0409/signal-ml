"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { NotebookCell } from "@/lib/jupyter-parser";
import { getNextUpVideos, getPrerequisiteVideos } from "@/lib/graph";
import type { CatalogVideo, Course, OpenBook, ResearchPaper, Track } from "@/lib/types";
import { WatchClient } from "./WatchClient";

interface StarterNB {
  title: string;
  cells: NotebookCell[];
}

interface WatchQueryClientProps {
  catalog: CatalogVideo[];
  tracks: Track[];
  courses: Course[];
  books: OpenBook[];
  papers: ResearchPaper[];
  notebooks: Record<string, StarterNB>;
}

export function WatchQueryClient({
  catalog,
  tracks,
  courses,
  books,
  papers,
  notebooks,
}: WatchQueryClientProps) {
  const searchParams = useSearchParams();
  const videoId = searchParams?.get("v") ?? catalog[0]?.video_id ?? "";

  const video = useMemo(
    () => catalog.find((v) => v.video_id === videoId),
    [catalog, videoId],
  );

  if (!video) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 space-y-3">
        <h1 className="text-lg font-semibold">Lecture not found</h1>
        <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
          No video matches ID <code className="font-mono">{videoId || "(empty)"}</code>.
        </p>
        <Link href="/" prefetch={false} className="inline-block rounded border px-3 py-1.5 text-xs font-mono">
          Back to Discover
        </Link>
      </div>
    );
  }

  const track = tracks.find((t) => t.track_id === video.track_id);
  const course = video.course_id ? courses.find((c) => c.course_id === video.course_id) : undefined;
  const prereqVideos = getPrerequisiteVideos(video, catalog, 4);
  const nextUpVideos = getNextUpVideos(video, catalog, 6);
  const starterNotebook = notebooks[video.video_id] ?? notebooks.default;
  const topicSet = new Set(video.subtopics);
  const companionBooks = books
    .filter((b) => b.track_id === video.track_id || b.subtopics.some((s) => topicSet.has(s)))
    .slice(0, 3);
  const companionPapers = papers
    .filter((p) => p.subtopics.some((s) => topicSet.has(s)) || p.track_id === video.track_id)
    .slice(0, 4);

  return (
    <WatchClient
      key={video.video_id}
      video={video}
      track={track}
      course={course}
      prereqVideos={prereqVideos}
      nextUpVideos={nextUpVideos}
      starterNotebook={starterNotebook}
      companionBooks={companionBooks}
      companionPapers={companionPapers}
    />
  );
}
