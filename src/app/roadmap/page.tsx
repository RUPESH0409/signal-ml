import type { Metadata } from "next";
import { RoadmapClient } from "@/components/RoadmapClient";
import { getCatalog, getCourses, getTracks } from "@/lib/data";

export const metadata: Metadata = {
  title: "Curriculum Roadmap — SignalML",
  description:
    "Prerequisite-ordered progression across 6 Data Science and AI tracks with local completion tracking.",
};

export default function RoadmapPage() {
  const tracks = getTracks();
  const courses = getCourses();
  const catalog = getCatalog();

  return <RoadmapClient tracks={tracks} courses={courses} catalog={catalog} />;
}
