import { Suspense } from "react";
import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import { WatchQueryClient } from "@/components/WatchQueryClient";
import {
  getBooks,
  getCatalog,
  getCourses,
  getPapers,
  getTracks,
  type StarterNotebook,
} from "@/lib/data";

export const metadata: Metadata = {
  title: "Watch & Practice — SignalML",
  description:
    "Distraction-free privacy YouTube player with split-screen Pyodide/Colab notebook workbench, community endorsements, and companion papers.",
};

export default function WatchIndexPage() {
  const catalog = getCatalog();
  const tracks = getTracks();
  const courses = getCourses();
  const books = getBooks();
  const papers = getPapers();
  const notebooks = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public", "data", "notebooks.json"), "utf-8"),
  ) as Record<string, StarterNotebook>;

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-12 font-mono text-xs" style={{ color: "var(--fg-subtle)" }}>
          Loading lecture...
        </div>
      }
    >
      <WatchQueryClient
        catalog={catalog}
        tracks={tracks}
        courses={courses}
        books={books}
        papers={papers}
        notebooks={notebooks}
      />
    </Suspense>
  );
}
