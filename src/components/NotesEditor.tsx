"use client";

import { useState } from "react";
import { Check, Eye, Pencil } from "lucide-react";
import { saveVideoNote } from "@/lib/storage";
import { useProfile } from "./ProfileProvider";

function renderSimpleMarkdown(md: string): string {
  const escaped = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/^### (.+)$/gm, '<h3 class="text-xs font-semibold mt-3 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-sm font-semibold mt-3 mb-1">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-base font-semibold mt-3 mb-1">$1</h1>')
    .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded font-mono text-[11px] bg-zinc-800/40">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/^- (.+)$/gm, '<li class="ml-4 list-disc">$1</li>')
    .replace(/\n/g, "<br/>");
}

export function NotesEditor({ videoId }: { videoId: string }) {
  const { profile, updateProfile } = useProfile();
  const [preview, setPreview] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const note = profile.notes[videoId] ?? "";

  const handleChange = (val: string) => {
    updateProfile(saveVideoNote(profile, videoId, val));
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1200);
  };

  return (
    <section
      className="rounded-md border p-4"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider font-mono">
            Quick Notes (Markdown)
          </h2>
          {savedFlag && (
            <span
              className="inline-flex items-center gap-1 font-mono text-[10px]"
              style={{ color: "var(--accent)" }}
            >
              <Check className="h-3 w-3" />
              Saved locally
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPreview((p) => !p)}
          className="inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10px]"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface-2)",
            color: "var(--fg-muted)",
          }}
        >
          {preview ? (
            <>
              <Pencil className="h-3 w-3" />
              Edit
            </>
          ) : (
            <>
              <Eye className="h-3 w-3" />
              Preview
            </>
          )}
        </button>
      </div>

      {preview ? (
        <div
          className="min-h-[140px] rounded border p-3 text-xs leading-relaxed"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--bg)",
            color: "var(--fg)",
          }}
          dangerouslySetInnerHTML={{
            __html: note.trim()
              ? renderSimpleMarkdown(note)
              : '<span style="color:var(--fg-subtle)">No notes yet. Switch to Edit to jot timestamps, equations, or key takeaways.</span>',
          }}
        />
      ) : (
        <textarea
          value={note}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="- 14:20 key derivation of scaled dot-product attention&#10;- Follow up: implement causal mask with torch.tril"
          rows={6}
          className="w-full resize-y rounded border p-3 font-mono text-xs leading-relaxed outline-none focus:ring-1"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--bg)",
            color: "var(--fg)",
          }}
        />
      )}
      <p className="mt-2 font-mono text-[10px]" style={{ color: "var(--fg-subtle)" }}>
        Auto-saved to browser localStorage under key &ldquo;{videoId}&rdquo;. Included in Sync JSON backups.
      </p>
    </section>
  );
}
