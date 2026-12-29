"use client";

import { X } from "lucide-react";
import { useProfile } from "./ProfileProvider";

const SHORTCUTS = [
  { key: "/", desc: "Focus instant fuzzy search" },
  { key: "j", desc: "Focus next video card" },
  { key: "k", desc: "Focus previous video card" },
  { key: "Enter", desc: "Open focused video" },
  { key: "b", desc: "Toggle bookmark on focused video" },
  { key: "m", desc: "Toggle watched status on focused video" },
  { key: "f", desc: "Switch to For You personalized ranking" },
  { key: "r", desc: "Open Curriculum Roadmap" },
  { key: "c", desc: "Toggle split-screen Practice Workbench" },
  { key: "Shift+Enter", desc: "Run active notebook cell" },
  { key: "?", desc: "Open this shortcuts reference" },
  { key: "Esc", desc: "Close modal or blur search" },
];

export function ShortcutsModal() {
  const { shortcutsOpen, setShortcutsOpen } = useProfile();
  if (!shortcutsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={() => setShortcutsOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-md border p-5"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight">Keyboard Shortcuts</h2>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label="Close shortcuts"
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--fg-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
          {SHORTCUTS.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between py-2 text-xs"
              style={{ borderColor: "var(--border)" }}
            >
              <span style={{ color: "var(--fg-muted)" }}>{item.desc}</span>
              <kbd className="kbd">{item.key}</kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
