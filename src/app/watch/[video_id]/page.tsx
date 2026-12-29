import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WatchClient } from "@/components/WatchClient";
import { getCatalog, getCourseById, getTracks, getVideoById } from "@/lib/data";
import { getNextUpVideos, getPrerequisiteVideos } from "@/lib/graph";

export function generateStaticParams() {
  return getCatalog().map((v) => ({ video_id: v.video_id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ video_id: string }>;
}): Promise<Metadata> {
  const { video_id } = await params;
  const video = getVideoById(video_id);
  if (!video) return { title: "Video Not Found — SignalML" };
  return {
    title: `${video.title} — SignalML`,
    description: video.summary,
  };
}

export default async function WatchPage({
  params,
}: {
  params: Promise<{ video_id: string }>;
}) {
  const { video_id } = await params;
  const video = getVideoById(video_id);
  if (!video) notFound();

  const catalog = getCatalog();
  const tracks = getTracks();
  const track = tracks.find((t) => t.track_id === video.track_id);
  const course = video.course_id ? getCourseById(video.course_id) : undefined;
  const prereqVideos = getPrerequisiteVideos(video, catalog, 4);
  const nextUpVideos = getNextUpVideos(video, catalog, 6);

  return (
    <WatchClient
      video={video}
      track={track}
      course={course}
      prereqVideos={prereqVideos}
      nextUpVideos={nextUpVideos}
    />
  );
}
