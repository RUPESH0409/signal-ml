"use client";

import { useRef, useState } from "react";
import { Check, Download, Upload, X } from "lucide-react";
import {
  createDefaultProfile,
  mergeProfiles,
  validateImportedProfileJson,
} from "@/lib/storage";
import { useProfile } from "./ProfileProvider";

export function SyncModal() {
  const { profile, updateProfile, syncOpen, setSyncOpen } = useProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [status, setStatus] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  if (!syncOpen) return null;

  const watchedCount = Object.values(profile.watched).filter((w) => w.completed).length;
  const notesCount = Object.keys(profile.notes).length;

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `signalml-backup-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({ kind: "ok", msg: "Exported local profile JSON." });
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const incoming = validateImportedProfileJson(text);
      const next = mode === "merge" ? mergeProfiles(profile, incoming) : incoming;
      updateProfile(next);
      setStatus({
        kind: "ok",
        msg:
          mode === "merge"
            ? `Merged backup (${incoming.bookmarks.length} bookmarks, ${Object.keys(incoming.notes).length} notes).`
            : "Replaced local profile from backup.",
      });
    } catch (err) {
      setStatus({
        kind: "err",
        msg: err instanceof Error ? err.message : "Invalid JSON backup file.",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Sync and backup profile"
      onClick={() => setSyncOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-md border p-5 space-y-4"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">Local Sync & Backup</h2>
            <p className="mt-0.5 text-[11px] font-mono" style={{ color: "var(--fg-subtle)" }}>
              No cloud account required. Export or import your state as JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSyncOpen(false)}
            aria-label="Close sync modal"
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--fg-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="grid grid-cols-3 gap-2 rounded border p-3 text-center font-mono text-[11px]"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface-2)",
          }}
        >
          <div>
            <div className="text-sm font-semibold tabular">{watchedCount}</div>
            <div style={{ color: "var(--fg-subtle)" }}>Watched</div>
          </div>
          <div>
            <div className="text-sm font-semibold tabular">{profile.bookmarks.length}</div>
            <div style={{ color: "var(--fg-subtle)" }}>Bookmarks</div>
          </div>
          <div>
            <div className="text-sm font-semibold tabular">{notesCount}</div>
            <div style={{ color: "var(--fg-subtle)" }}>Notes</div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="flex w-full items-center justify-center gap-2 rounded border px-3 py-2 text-xs font-medium transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--fg)",
            color: "var(--bg)",
            borderColor: "var(--fg)",
          }}
        >
          <Download className="h-3.5 w-3.5" />
          Export Profile (.json)
        </button>

        <div className="border-t pt-4 space-y-3" style={{ borderColor: "var(--border)" }}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Import mode</span>
            <div className="flex gap-1 font-mono text-[11px]">
              {(["merge", "replace"] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setMode(opt)}
                  className="rounded border px-2 py-0.5 capitalize"
                  style={{
                    borderColor: mode === opt ? "var(--fg)" : "var(--border)",
                    backgroundColor: mode === opt ? "var(--surface-2)" : "transparent",
                    color: mode === opt ? "var(--fg)" : "var(--fg-muted)",
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleImportFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded border px-3 py-2 text-xs font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: "var(--surface-2)",
              color: "var(--fg)",
              borderColor: "var(--border-strong)",
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            Import Backup JSON
          </button>

          <button
            type="button"
            onClick={() => {
              updateProfile(createDefaultProfile());
              setStatus({ kind: "ok", msg: "Local profile reset." });
            }}
            className="w-full text-center text-[11px] underline-offset-2 hover:underline"
            style={{ color: "var(--fg-subtle)" }}
          >
            Reset local state
          </button>
        </div>

        {status && (
          <div
            className="flex items-center gap-2 rounded border px-3 py-2 text-xs"
            style={{
              borderColor: status.kind === "ok" ? "var(--accent)" : "var(--danger)",
              backgroundColor: status.kind === "ok" ? "var(--accent-soft)" : "transparent",
              color: status.kind === "ok" ? "var(--accent)" : "var(--danger)",
            }}
          >
            {status.kind === "ok" && <Check className="h-3.5 w-3.5 shrink-0" />}
            <span>{status.msg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
