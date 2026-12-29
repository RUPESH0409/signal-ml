"use client";

import { useMemo, useState } from "react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Search,
} from "lucide-react";
import { DIFFICULTY_LABELS, subtopicLabel } from "@/lib/format";
import { toggleLibraryBookmark, toggleLibraryRead } from "@/lib/storage";
import type { DifficultyLevel, OpenBook, ResearchPaper, Track, TrackId } from "@/lib/types";
import { useProfile } from "./ProfileProvider";

interface LibraryClientProps {
  books: OpenBook[];
  papers: ResearchPaper[];
  tracks: Track[];
}

type LibraryTab = "all" | "books" | "papers";

export function LibraryClient({ books, papers, tracks }: LibraryClientProps) {
  const { profile, updateProfile } = useProfile();
  const [tab, setTab] = useState<LibraryTab>("all");
  const [query, setQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState<TrackId | "all">("all");
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyLevel | "all">("all");

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.track_id, t])), [tracks]);
  const readSet = useMemo(() => new Set(profile.libraryRead ?? []), [profile.libraryRead]);
  const bmSet = useMemo(() => new Set(profile.libraryBookmarks ?? []), [profile.libraryBookmarks]);

  const q = query.trim().toLowerCase();

  const filteredBooks = useMemo(() => {
    if (tab === "papers") return [];
    return books.filter((b) => {
      if (trackFilter !== "all" && b.track_id !== trackFilter) return false;
      if (difficultyFilter !== "all" && b.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return `${b.title} ${b.authors} ${b.summary} ${b.subtopics.join(" ")}`.toLowerCase().includes(q);
    });
  }, [books, difficultyFilter, q, tab, trackFilter]);

  const filteredPapers = useMemo(() => {
    if (tab === "books") return [];
    return papers
      .filter((p) => {
        if (trackFilter !== "all" && p.track_id !== trackFilter) return false;
        if (difficultyFilter !== "all" && p.difficulty !== difficultyFilter) return false;
        if (!q) return true;
        return `${p.title} ${p.authors} ${p.arxiv_id} ${p.summary} ${p.subtopics.join(" ")}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.year - a.year);
  }, [difficultyFilter, papers, q, tab, trackFilter]);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 space-y-5">
      <div
        className="flex flex-col gap-3 border-b pb-4 md:flex-row md:items-end md:justify-between"
        style={{ borderColor: "var(--border)" }}
      >
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Open Books &amp; Research Papers</h1>
          <p className="mt-1 text-xs max-w-2xl" style={{ color: "var(--fg-muted)" }}>
            Legally free open-source textbooks and arXiv API-verified seminal papers spanning all 6
            SignalML tracks. Reading progress and bookmarks stay local in your browser.
          </p>
        </div>
        <div className="font-mono text-[11px] tabular" style={{ color: "var(--fg-subtle)" }}>
          {books.length} books · {papers.length} papers · {readSet.size} read
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-1 font-mono text-[11px]">
          {(
            [
              { id: "all", label: `All (${books.length + papers.length})` },
              { id: "books", label: `Open Books (${books.length})` },
              { id: "papers", label: `Papers (${papers.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="rounded border px-2.5 py-1.5"
                style={{
                  borderColor: active ? "var(--fg)" : "var(--border)",
                  backgroundColor: active ? "var(--fg)" : "var(--surface)",
                  color: active ? "var(--bg)" : "var(--fg-muted)",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: "var(--fg-subtle)" }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, authors, arXiv ID..."
              aria-label="Search library"
              className="h-8 w-56 rounded border pl-8 pr-2 text-xs outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--fg)",
              }}
            />
          </div>

          <select
            aria-label="Filter library by track"
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value as TrackId | "all")}
            className="h-8 rounded border px-2 text-[11px] outline-none"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg)",
            }}
          >
            <option value="all">Track: All</option>
            {tracks.map((t) => (
              <option key={t.track_id} value={t.track_id}>
                {t.order}. {t.short_title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter library by difficulty"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as DifficultyLevel | "all")}
            className="h-8 rounded border px-2 text-[11px] outline-none"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--fg)",
            }}
          >
            <option value="all">Difficulty: All</option>
            {(Object.keys(DIFFICULTY_LABELS) as DifficultyLevel[]).map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Books Section */}
      {filteredBooks.length > 0 && (
        <section className="space-y-3">
          <h2 className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider">
            <BookOpen className="h-3.5 w-3.5" />
            Open-Source &amp; Free Textbooks ({filteredBooks.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredBooks.map((book) => {
              const isRead = readSet.has(book.book_id);
              const isBm = bmSet.has(book.book_id);
              const track = trackMap.get(book.track_id);
              return (
                <article
                  key={book.book_id}
                  className="flex flex-col gap-2.5 rounded-md border p-4"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2 font-mono text-[10px]">
                    <span
                      className="rounded border px-1.5 py-0.5"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--surface-2)",
                        color: "var(--fg-muted)",
                      }}
                    >
                      {track?.short_title ?? book.track_id}
                    </span>
                    <span style={{ color: "var(--fg-subtle)" }}>
                      {DIFFICULTY_LABELS[book.difficulty]} · {book.year}
                    </span>
                  </div>

                  <a
                    href={book.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group text-sm font-semibold leading-snug hover:underline underline-offset-2"
                  >
                    {book.title}{" "}
                    <ExternalLink className="inline h-3 w-3 opacity-50 group-hover:opacity-100" />
                  </a>

                  <div className="font-mono text-[10.5px]" style={{ color: "var(--fg-muted)" }}>
                    {book.authors} · {book.license}
                  </div>

                  <p className="text-[11.5px] leading-relaxed" style={{ color: "var(--fg-subtle)" }}>
                    {book.summary}
                  </p>

                  <div
                    className="mt-auto flex items-center justify-between gap-2 border-t pt-2.5"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <a
                      href={book.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[10px] font-medium hover:underline"
                      style={{ color: "var(--fg)" }}
                    >
                      Read Free →
                    </a>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateProfile(toggleLibraryRead(profile, book.book_id))}
                        aria-label={isRead ? "Mark unread" : "Mark read"}
                        className="rounded p-1"
                        style={{
                          color: isRead ? "var(--accent)" : "var(--fg-subtle)",
                          backgroundColor: isRead ? "var(--accent-soft)" : "transparent",
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateProfile(toggleLibraryBookmark(profile, book.book_id))}
                        aria-label={isBm ? "Remove bookmark" : "Bookmark book"}
                        className="rounded p-1"
                        style={{
                          color: isBm ? "var(--fg)" : "var(--fg-subtle)",
                        }}
                      >
                        <Bookmark className="h-3.5 w-3.5" fill={isBm ? "currentColor" : "none"} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Papers Section */}
      {filteredPapers.length > 0 && (
        <section className="space-y-3">
          <h2 className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider">
            <FileText className="h-3.5 w-3.5" />
            Seminal Research Papers ({filteredPapers.length})
          </h2>
          <div
            className="divide-y rounded-md border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            {filteredPapers.map((paper) => {
              const isRead = readSet.has(paper.paper_id);
              const isBm = bmSet.has(paper.paper_id);
              const track = trackMap.get(paper.track_id);
              return (
                <article
                  key={paper.paper_id}
                  className="flex flex-col gap-2 p-4 md:flex-row md:items-start md:justify-between"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                      <span
                        className="rounded border px-1.5 py-0.5"
                        style={{
                          borderColor: "var(--border)",
                          backgroundColor: "var(--surface-2)",
                          color: "var(--fg-muted)",
                        }}
                      >
                        {track?.short_title ?? paper.track_id}
                      </span>
                      <span className="tabular" style={{ color: "var(--fg-subtle)" }}>
                        arXiv:{paper.arxiv_id}
                      </span>
                      <span className="tabular" style={{ color: "var(--fg-subtle)" }}>
                        {paper.year}
                      </span>
                      <span style={{ color: "var(--fg-subtle)" }}>
                        {DIFFICULTY_LABELS[paper.difficulty]}
                      </span>
                    </div>

                    <a
                      href={paper.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-sm font-semibold leading-snug hover:underline underline-offset-2"
                    >
                      {paper.title}
                    </a>

                    <div className="font-mono text-[10.5px]" style={{ color: "var(--fg-muted)" }}>
                      {paper.authors}
                    </div>

                    <p className="text-[11.5px] leading-relaxed" style={{ color: "var(--fg-subtle)" }}>
                      {paper.summary}
                    </p>

                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {paper.subtopics.map((st) => (
                        <span
                          key={st}
                          className="rounded border px-1.5 py-0.5 font-mono text-[9.5px]"
                          style={{
                            borderColor: "var(--border)",
                            color: "var(--fg-muted)",
                          }}
                        >
                          {subtopicLabel(st)}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 md:flex-col md:items-end">
                    <div className="flex items-center gap-1.5 font-mono text-[10px]">
                      <a
                        href={paper.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded border px-2 py-1 hover:opacity-90"
                        style={{ borderColor: "var(--border-strong)", backgroundColor: "var(--surface-2)" }}
                      >
                        Abstract
                      </a>
                      <a
                        href={paper.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded border px-2 py-1 hover:opacity-90"
                        style={{ borderColor: "var(--fg)", backgroundColor: "var(--fg)", color: "var(--bg)" }}
                      >
                        PDF
                      </a>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateProfile(toggleLibraryRead(profile, paper.paper_id))}
                        aria-label={isRead ? "Mark unread" : "Mark read"}
                        className="rounded p-1"
                        style={{
                          color: isRead ? "var(--accent)" : "var(--fg-subtle)",
                          backgroundColor: isRead ? "var(--accent-soft)" : "transparent",
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateProfile(toggleLibraryBookmark(profile, paper.paper_id))}
                        aria-label={isBm ? "Remove bookmark" : "Bookmark paper"}
                        className="rounded p-1"
                        style={{
                          color: isBm ? "var(--fg)" : "var(--fg-subtle)",
                        }}
                      >
                        <Bookmark className="h-3.5 w-3.5" fill={isBm ? "currentColor" : "none"} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
