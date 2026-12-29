"use client";

import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";

interface CodeEditorProps {
  value: string;
  language: "python" | "markdown";
  isDark: boolean;
  onChange: (next: string) => void;
  onExecute?: () => void;
}

export function CodeEditor({
  value,
  language,
  isDark,
  onChange,
  onExecute,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onExecuteRef = useRef(onExecute);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onExecuteRef.current = onExecute;
  }, [onExecute]);

  useEffect(() => {
    if (!hostRef.current) return;
    const baseTheme = EditorView.theme({
      "&": {
        fontSize: "12px",
        fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
        backgroundColor: "var(--bg)",
        color: "var(--fg)",
      },
      ".cm-content": {
        padding: "8px 10px",
        minHeight: "48px",
      },
      ".cm-scroller": {
        overflow: "auto",
      },
      "&.cm-focused": {
        outline: "none",
      },
    });

    const runKeymap = keymap.of([
      {
        key: "Shift-Enter",
        run: () => {
          onExecuteRef.current?.();
          return true;
        },
      },
      indentWithTab,
      ...defaultKeymap,
      ...historyKeymap,
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        runKeymap,
        history(),
        EditorView.lineWrapping,
        language === "python" ? python() : markdown(),
        ...(isDark ? [oneDark] : []),
        baseTheme,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate editor when language or theme switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, isDark]);

  // Keep external resets in sync (e.g., Reset to Starter Notebook)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return <div ref={hostRef} className="w-full overflow-hidden rounded-b" />;
}
