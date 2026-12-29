"use client";

import { useEffect, useRef, useState } from "react";
import { Code2, GripVertical, PanelRightClose } from "lucide-react";
import type { NotebookCell } from "@/lib/jupyter-parser";
import { NotebookWorkbench } from "./NotebookWorkbench";
import { useProfile } from "./ProfileProvider";

interface SplitWorkbenchLayoutProps {
  videoId: string;
  notebookTitle: string;
  starterCells: NotebookCell[];
  leftContent: (isOpen: boolean) => React.ReactNode;
}

/**
 * Resizable split-screen container pairing a YouTube lecture on the left
 * with the interactive Pyodide/Colab Practice Notebook on the right.
 * Toggleable via keyboard shortcut `c`.
 */
export function SplitWorkbenchLayout({
  videoId,
  notebookTitle,
  starterCells,
  leftContent,
}: SplitWorkbenchLayoutProps) {
  const { settingsOpen, syncOpen, shortcutsOpen } = useProfile();
  const [open, setOpen] = useState(false);
  const [splitPct, setSplitPct] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen || syncOpen || shortcutsOpen) return;
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          Boolean(target.closest(".cm-editor")));
      if (inEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "c") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen, shortcutsOpen, syncOpen]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(30, Math.min(72, pct)));
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          data-workbench-toggle="true"
          className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors hover:opacity-90"
          style={{
            borderColor: open ? "var(--fg)" : "var(--border-strong)",
            backgroundColor: open ? "var(--fg)" : "var(--surface)",
            color: open ? "var(--bg)" : "var(--fg)",
          }}
        >
          {open ? (
            <>
              <PanelRightClose className="h-3.5 w-3.5" />
              Close Practice Workbench
            </>
          ) : (
            <>
              <Code2 className="h-3.5 w-3.5" />
              Practice Workbench
            </>
          )}
          <kbd
            className="ml-1 rounded border px-1 text-[9px]"
            style={{
              borderColor: open ? "rgba(0,0,0,0.25)" : "var(--border-strong)",
              opacity: 0.75,
            }}
          >
            c
          </kbd>
        </button>
      </div>

      {!open ? (
        leftContent(false)
      ) : (
        <div
          ref={containerRef}
          className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:gap-0"
        >
          <div
            className="min-w-0 lg:pr-2"
            style={{ flexBasis: `${splitPct}%`, flexShrink: 0 }}
          >
            {leftContent(true)}
          </div>

          {/* Drag handle on desktop */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize practice workbench"
            onPointerDown={() => {
              draggingRef.current = true;
              document.body.style.cursor = "col-resize";
            }}
            className="hidden lg:flex w-3 shrink-0 cursor-col-resize items-center justify-center rounded hover:opacity-100 opacity-50 transition-opacity"
            style={{ color: "var(--fg-subtle)" }}
          >
            <GripVertical className="h-4 w-4" />
          </div>

          <div
            className="min-w-0 lg:pl-2 lg:h-[82vh] lg:sticky lg:top-16"
            style={{ flex: 1, minHeight: "520px" }}
          >
            <NotebookWorkbench
              videoId={videoId}
              title={notebookTitle}
              starterCells={starterCells}
            />
          </div>
        </div>
      )}
    </div>
  );
}
