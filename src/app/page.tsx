import { Suspense } from "react";
import { DiscoverClient } from "@/components/DiscoverClient";
import { getCatalog, getCourses, getTracks } from "@/lib/data";

export default function HomePage() {
  const catalog = getCatalog();
  const tracks = getTracks();
  const courses = getCourses();

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-8 font-mono text-xs" style={{ color: "var(--fg-subtle)" }}>
          Loading catalog...
        </div>
      }
    >
      <DiscoverClient catalog={catalog} tracks={tracks} courses={courses} />
    </Suspense>
  );
}
