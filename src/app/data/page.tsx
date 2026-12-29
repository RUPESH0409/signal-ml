import type { Metadata } from "next";
import { DataPageClient } from "@/components/DataPageClient";
import { getDataMarkdown, getStats, getTracks } from "@/lib/data";

export const metadata: Metadata = {
  title: "Open Dataset & Methodology — SignalML",
  description:
    "Download SignalML's ToS-compliant open signal bundle, inspect live statistics, and read DATA.md.",
};

export default function DataPage() {
  const stats = getStats();
  const tracks = getTracks();
  const dataMarkdown = getDataMarkdown();

  return <DataPageClient stats={stats} tracks={tracks} dataMarkdown={dataMarkdown} />;
}
