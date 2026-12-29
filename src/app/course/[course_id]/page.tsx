import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoursePlayerClient } from "@/components/CoursePlayerClient";
import { getCatalog, getCourseById, getCourses, getStarterNotebook } from "@/lib/data";

export function generateStaticParams() {
  return getCourses().map((c) => ({ course_id: c.course_id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ course_id: string }>;
}): Promise<Metadata> {
  const { course_id } = await params;
  const course = getCourseById(course_id);
  if (!course) return { title: "Course Not Found — SignalML" };
  return {
    title: `${course.title} — SignalML`,
    description: course.description,
  };
}

export default async function CoursePage({
  params,
}: {
  params: Promise<{ course_id: string }>;
}) {
  const { course_id } = await params;
  const course = getCourseById(course_id);
  if (!course) notFound();

  const catalog = getCatalog();
  const byId = new Map(catalog.map((v) => [v.video_id, v]));
  const lectures = course.video_ids
    .map((id) => byId.get(id))
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  const starterNotebooks = Object.fromEntries(
    lectures.map((lec) => [lec.video_id, getStarterNotebook(lec.video_id)]),
  );

  return (
    <CoursePlayerClient
      course={course}
      lectures={lectures}
      starterNotebooks={starterNotebooks}
    />
  );
}
