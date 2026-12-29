import type { Metadata } from "next";
import { LibraryClient } from "@/components/LibraryClient";
import { getBooks, getPapers, getTracks } from "@/lib/data";

export const metadata: Metadata = {
  title: "Open Books & Research Papers — SignalML",
  description:
    "Curated legally free Data Science & AI textbooks and seminal arXiv papers across all 6 curriculum tracks.",
};

export default function LibraryPage() {
  const books = getBooks();
  const papers = getPapers();
  const tracks = getTracks();

  return <LibraryClient books={books} papers={papers} tracks={tracks} />;
}
