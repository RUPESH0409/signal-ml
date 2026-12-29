import fs from "node:fs";
import path from "node:path";
import type { NotebookCell } from "./jupyter-parser";
import type { CatalogVideo, Course, DatasetStats, OpenBook, ResearchPaper, Track } from "./types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

function readJson<T>(filename: string): T {
  const fullPath = path.join(DATA_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, "utf-8")) as T;
}

export function getCatalog(): CatalogVideo[] {
  return readJson<CatalogVideo[]>("catalog.json");
}

export function getCourses(): Course[] {
  return readJson<Course[]>("courses.json");
}

export function getTracks(): Track[] {
  return readJson<Track[]>("tracks.json");
}

export function getBooks(): OpenBook[] {
  return readJson<OpenBook[]>("books.json");
}

export function getPapers(): ResearchPaper[] {
  return readJson<ResearchPaper[]>("papers.json");
}

export interface StarterNotebook {
  video_id: string;
  title: string;
  cells: NotebookCell[];
}

export function getStarterNotebook(videoId: string): StarterNotebook {
  const map = readJson<Record<string, StarterNotebook>>("notebooks.json");
  return map[videoId] ?? map.default;
}

export function getStats(): DatasetStats {
  return readJson<DatasetStats>("stats.json");
}

export function getDataMarkdown(): string {
  return fs.readFileSync(path.join(DATA_DIR, "DATA.md"), "utf-8");
}

export function getVideoById(videoId: string): CatalogVideo | undefined {
  return getCatalog().find((v) => v.video_id === videoId);
}

export function getCourseById(courseId: string): Course | undefined {
  return getCourses().find((c) => c.course_id === courseId);
}
