import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-20">
      <span
        className="rounded border px-2 py-0.5 font-mono text-[11px]"
        style={{
          borderColor: "var(--border-strong)",
          backgroundColor: "var(--surface-2)",
          color: "var(--fg-muted)",
        }}
      >
        404
      </span>
      <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
        The video, course, or route you requested does not exist in this SignalML index.
      </p>
      <div className="flex items-center gap-2 pt-2 font-mono text-xs">
        <Link
          href="/"
          prefetch={false}
          className="rounded border px-3 py-1.5 font-medium"
          style={{
            backgroundColor: "var(--fg)",
            color: "var(--bg)",
            borderColor: "var(--fg)",
          }}
        >
          Back to Discover
        </Link>
        <Link
          href="/roadmap/"
          prefetch={false}
          className="rounded border px-3 py-1.5"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--surface)",
            color: "var(--fg)",
          }}
        >
          Roadmap
        </Link>
      </div>
    </div>
  );
}
