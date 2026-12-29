"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Unplug,
  Zap,
} from "lucide-react";
import {
  buildColabOAuthUrl,
  clearSessionAccessToken,
  createColabRuntime,
  createIsolatedJupyterSession,
  deleteColabRuntime,
  deleteJupyterSession,
  exchangeOAuthCodeIfPresent,
  fetchColabSpecs,
  getColabEnvConfig,
  listColabRuntimes,
  openColabKernelWebSocket,
  readSessionAccessToken,
  refreshColabRuntime,
  restartJupyterKernel,
  type ColabRuntime,
  type ColabRuntimeSpec,
} from "@/lib/colab-client";
import {
  detectGpuLibraryImport,
  parseJupyterMessage,
  sanitizeOutputHtml,
  serializeToIpynb,
  type CellOutput,
  type NotebookCell,
} from "@/lib/jupyter-parser";
import { CodeEditor } from "./CodeEditor";
import { useProfile } from "./ProfileProvider";

const NOTEBOOKS_STORAGE_KEY = "signalml_notebooks_v1";
const IDLE_WARN_MS = 85 * 60 * 1000; // Warn 5m before Colab's ~90 min idle timeout

interface NotebookWorkbenchProps {
  videoId: string;
  title: string;
  starterCells: NotebookCell[];
}

type EngineMode = "pyodide" | "colab";
type RuntimeState = "disconnected" | "provisioning" | "connected";

function renderMarkdownCell(md: string): string {
  const escaped = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/^### (.+)$/gm, '<h3 class="text-xs font-semibold mt-2 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-sm font-semibold mt-2 mb-1">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-base font-semibold mt-1 mb-1">$1</h1>')
    .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded font-mono text-[11px] bg-zinc-500/20">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br/>");
}

function loadSavedCells(videoId: string, fallback: NotebookCell[]): NotebookCell[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(NOTEBOOKS_STORAGE_KEY);
    if (!raw) return fallback;
    const all = JSON.parse(raw) as Record<string, NotebookCell[]>;
    const saved = all[videoId];
    return Array.isArray(saved) && saved.length > 0 ? saved : fallback;
  } catch {
    return fallback;
  }
}

function persistCells(videoId: string, cells: NotebookCell[]): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(NOTEBOOKS_STORAGE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, NotebookCell[]>) : {};
    // Strip large PNG blobs if approaching quota; keep code & text
    all[videoId] = cells.map((c) => ({ ...c }));
    window.localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Fallback: persist source cells without outputs
    try {
      const raw = window.localStorage.getItem(NOTEBOOKS_STORAGE_KEY);
      const all = raw ? (JSON.parse(raw) as Record<string, NotebookCell[]>) : {};
      all[videoId] = cells.map((c) => ({ ...c, outputs: [] }));
      window.localStorage.setItem(NOTEBOOKS_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // Ignore quota errors
    }
  }
}

export function NotebookWorkbench({
  videoId,
  title,
  starterCells,
}: NotebookWorkbenchProps) {
  const { profile } = useProfile();
  const isDark = profile.theme !== "light";

  const [cells, setCells] = useState<NotebookCell[]>(() => starterCells);
  const [hydratedVideoId, setHydratedVideoId] = useState<string>("");
  const [editingMarkdownId, setEditingMarkdownId] = useState<string | null>(null);
  const [runningCellId, setRunningCellId] = useState<string | null>(null);
  const [execCounter, setExecCounter] = useState(1);

  // Runtime engine state
  const [engine, setEngine] = useState<EngineMode>("pyodide");
  const [pyodideStatus, setPyodideStatus] = useState<string>("Idle (loads on first run)");
  const [gpuWarningLib, setGpuWarningLib] = useState<string | null>(null);

  // Colab API state (access token kept ONLY in sessionStorage / ref)
  const [colabStatus, setColabStatus] = useState<RuntimeState>("disconnected");
  const [colabError, setColabError] = useState<string | null>(null);
  const [colabSpecs, setColabSpecs] = useState<ColabRuntimeSpec[]>([]);
  const [selectedSpecId, setSelectedSpecId] = useState<string>("");
  const [idleWarning, setIdleWarning] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const runTargetRef = useRef<string | null>(null);
  const colabTokenRef = useRef<string | null>(null);
  const colabRuntimeRef = useRef<ColabRuntime | null>(null);
  const colabSessionIdRef = useRef<string | null>(null);
  const colabKernelIdRef = useRef<string | null>(null);
  const colabWsRef = useRef<WebSocket | null>(null);
  const activeMsgIdRef = useRef<string | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  // Load saved cells from localStorage after mount / videoId change without effect cascade
  if (hydratedVideoId !== videoId && typeof window !== "undefined") {
    const loaded = loadSavedCells(videoId, starterCells);
    setHydratedVideoId(videoId);
    setCells(loaded);
  }

  useEffect(() => {
    if (hydratedVideoId === videoId) {
      persistCells(videoId, cells);
    }
  }, [cells, hydratedVideoId, videoId]);

  const appendOutput = useCallback((cellId: string, output: CellOutput) => {
    setCells((prev) =>
      prev.map((c) => {
        if (c.id !== cellId) return c;
        // Merge consecutive stream chunks of same name for crisp streaming UX
        const last = c.outputs[c.outputs.length - 1];
        if (
          output.output_type === "stream" &&
          last?.output_type === "stream" &&
          last.name === output.name
        ) {
          const merged = [...c.outputs];
          merged[merged.length - 1] = { ...last, text: last.text + output.text };
          return { ...c, outputs: merged };
        }
        return { ...c, outputs: [...c.outputs, output] };
      }),
    );
  }, []);

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return workerRef.current;
    const worker = new Worker("/pyodide-worker.js");
    worker.onmessage = (ev) => {
      const data = ev.data as {
        type: string;
        status?: string;
        message?: string;
        id?: string;
        msg?: Record<string, unknown>;
      };
      if (data.type === "status") {
        setPyodideStatus(data.message ?? data.status ?? "Ready");
      } else if (data.type === "output" && data.msg && runTargetRef.current) {
        const parsed = parseJupyterMessage(data.msg);
        if (parsed) appendOutput(runTargetRef.current, parsed);
      } else if (data.type === "done") {
        setRunningCellId(null);
        runTargetRef.current = null;
      }
    };
    workerRef.current = worker;
    return worker;
  }, [appendOutput]);

  // Check OAuth callback code on mount & restore existing session token if present
  useEffect(() => {
    let active = true;
    const boot = async () => {
      try {
        const exchanged = await exchangeOAuthCodeIfPresent();
        const existing = exchanged ?? readSessionAccessToken();
        if (active && existing) {
          colabTokenRef.current = existing;
          const specs = await fetchColabSpecs(existing).catch(() => []);
          if (active && specs.length > 0) {
            setColabSpecs(specs);
            setSelectedSpecId(specs[0].id);
          }
        }
      } catch (err) {
        if (active) setColabError(err instanceof Error ? err.message : "Colab OAuth error");
      }
    };
    void boot();
    return () => {
      active = false;
      workerRef.current?.terminate();
      workerRef.current = null;
      colabWsRef.current?.close();
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, []);

  const scheduleTokenRefresh = useCallback((runtime: ColabRuntime) => {
    const schedule = (rt: ColabRuntime) => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      const expireMs = rt.connectionInfo?.expireTime
        ? new Date(rt.connectionInfo.expireTime).getTime() - Date.now()
        : 55 * 60 * 1000;
      const delay = Math.max(60_000, expireMs - 5 * 60 * 1000);
      refreshTimerRef.current = window.setTimeout(async () => {
        if (!colabTokenRef.current || !colabRuntimeRef.current?.id) return;
        try {
          const updated = await refreshColabRuntime(
            colabTokenRef.current,
            colabRuntimeRef.current.id,
          );
          colabRuntimeRef.current = updated;
          schedule(updated);
        } catch {
          setColabError("Colab proxy token refresh failed. Reconnect runtime.");
        }
      }, delay);
    };
    schedule(runtime);
  }, []);

  const resetIdleTimer = useCallback(() => {
    setIdleWarning(false);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => setIdleWarning(true), IDLE_WARN_MS);
  }, []);

  const handleConnectColab = async () => {
    setColabError(null);
    const cfg = getColabEnvConfig();
    if (!cfg.configured) {
      setColabError(cfg.missingReason);
      return;
    }

    try {
      const token = colabTokenRef.current ?? readSessionAccessToken();
      if (!token) {
        const oauthUrl = await buildColabOAuthUrl();
        window.location.href = oauthUrl;
        return;
      }
      colabTokenRef.current = token;
      setColabStatus("provisioning");

      const specs = colabSpecs.length > 0 ? colabSpecs : await fetchColabSpecs(token);
      setColabSpecs(specs);
      const specId = selectedSpecId || specs[0]?.id || "cpu";
      setSelectedSpecId(specId);

      // Always check for and reuse an active runtime before creating a new VM
      const existing = await listColabRuntimes(token);
      const runtime =
        existing.find((r) => r.connectionInfo?.url) ??
        (await createColabRuntime(token, specId));
      colabRuntimeRef.current = runtime;

      // Isolate state between video lessons via a separate Jupyter session on the reused VM
      const { sessionId, kernelId } = await createIsolatedJupyterSession(
        token,
        runtime.id,
        videoId,
      );
      colabSessionIdRef.current = sessionId;
      colabKernelIdRef.current = kernelId;

      const ws = openColabKernelWebSocket(token, runtime.id, kernelId);
      ws.onmessage = (ev) => {
        const raw = typeof ev.data === "string" ? ev.data : "";
        if (!raw || !runTargetRef.current) return;
        try {
          const msg = JSON.parse(raw) as {
            header?: { msg_type?: string };
            parent_header?: { msg_id?: string };
            content?: { execution_state?: string };
          };
          if (activeMsgIdRef.current && msg.parent_header?.msg_id !== activeMsgIdRef.current) {
            return;
          }
          const parsed = parseJupyterMessage(msg);
          if (parsed) appendOutput(runTargetRef.current, parsed);
          if (msg.header?.msg_type === "status" && msg.content?.execution_state === "idle") {
            setRunningCellId(null);
            runTargetRef.current = null;
            activeMsgIdRef.current = null;
          }
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        setColabStatus("disconnected");
      };
      colabWsRef.current = ws;

      scheduleTokenRefresh(runtime);
      resetIdleTimer();
      setEngine("colab");
      setGpuWarningLib(null);
      setColabStatus("connected");
    } catch (err) {
      setColabStatus("disconnected");
      setColabError(err instanceof Error ? err.message : "Failed to connect Colab runtime.");
    }
  };

  const handleRestartSession = async () => {
    setColabError(null);
    if (engine === "pyodide") {
      workerRef.current?.postMessage({ type: "restart" });
      setExecCounter(1);
      setPyodideStatus("Session reset");
      return;
    }
    if (colabTokenRef.current && colabRuntimeRef.current?.id && colabKernelIdRef.current) {
      await restartJupyterKernel(
        colabTokenRef.current,
        colabRuntimeRef.current.id,
        colabKernelIdRef.current,
      ).catch((err) => setColabError(String(err)));
      setExecCounter(1);
      resetIdleTimer();
    }
  };

  const handleDisconnectColab = async (deleteVm = false) => {
    if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    setIdleWarning(false);
    colabWsRef.current?.close();
    colabWsRef.current = null;
    if (colabTokenRef.current && colabRuntimeRef.current?.id) {
      if (colabSessionIdRef.current) {
        await deleteJupyterSession(
          colabTokenRef.current,
          colabRuntimeRef.current.id,
          colabSessionIdRef.current,
        ).catch(() => {});
      }
      if (deleteVm) {
        await deleteColabRuntime(colabTokenRef.current, colabRuntimeRef.current.id).catch(() => {});
      }
    }
    colabRuntimeRef.current = null;
    colabSessionIdRef.current = null;
    colabKernelIdRef.current = null;
    colabTokenRef.current = null;
    clearSessionAccessToken();
    setColabStatus("disconnected");
    setEngine("pyodide");
  };

  const executeCell = useCallback(
    (cellId: string) => {
      const cell = cells.find((c) => c.id === cellId);
      if (!cell) return;
      if (cell.cell_type === "markdown") {
        setEditingMarkdownId(null);
        return;
      }

      const detectedGpu = detectGpuLibraryImport(cell.source);
      if (engine === "pyodide" && detectedGpu) {
        setGpuWarningLib(detectedGpu);
      } else if (detectedGpu === null) {
        setGpuWarningLib(null);
      }

      const count = execCounter;
      setExecCounter((n) => n + 1);
      setRunningCellId(cellId);
      runTargetRef.current = cellId;
      setCells((prev) =>
        prev.map((c) => (c.id === cellId ? { ...c, execution_count: count, outputs: [] } : c)),
      );

      if (engine === "colab" && colabWsRef.current?.readyState === WebSocket.OPEN) {
        resetIdleTimer();
        const msgId = `sig-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        activeMsgIdRef.current = msgId;
        colabWsRef.current.send(
          JSON.stringify({
            header: {
              msg_id: msgId,
              msg_type: "execute_request",
              username: "signalml",
              session: colabSessionIdRef.current ?? "signalml",
              date: new Date().toISOString(),
              version: "5.3",
            },
            parent_header: {},
            metadata: {},
            content: {
              code: cell.source,
              silent: false,
              store_history: true,
              user_expressions: {},
              allow_stdin: false,
            },
            channel: "shell",
          }),
        );
        return;
      }

      // Default zero-login Pyodide Web Worker execution
      const worker = ensureWorker();
      worker.postMessage({ type: "run", id: cellId, code: cell.source });
    },
    [cells, engine, ensureWorker, execCounter, resetIdleTimer],
  );

  const updateCellSource = (id: string, source: string) => {
    setCells((prev) => prev.map((c) => (c.id === id ? { ...c, source } : c)));
  };

  const addCell = (type: "code" | "markdown") => {
    const newCell: NotebookCell = {
      id: `cell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      cell_type: type,
      source: type === "code" ? "# Write Python code here\n" : "## Notes\n",
      execution_count: null,
      outputs: [],
    };
    setCells((prev) => [...prev, newCell]);
    if (type === "markdown") setEditingMarkdownId(newCell.id);
  };

  const moveCell = (idx: number, delta: -1 | 1) => {
    setCells((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const deleteCell = (id: string) => {
    setCells((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const handleExportIpynb = () => {
    const raw = serializeToIpynb({
      video_id: videoId,
      title,
      cells,
      updatedAt: new Date().toISOString(),
    });
    const blob = new Blob([raw], { type: "application/x-ipynb+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `signalml-${videoId}.ipynb`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-md border"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)",
      }}
    >
      {/* Runtime Status & Control Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 font-mono text-[10px]"
        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-2)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Execution runtime engine"
            value={engine}
            onChange={(e) => {
              const next = e.target.value as EngineMode;
              if (next === "colab" && colabStatus !== "connected") {
                void handleConnectColab();
              } else {
                setEngine(next);
              }
            }}
            className="h-7 rounded border px-1.5 text-[10px] outline-none"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--bg)",
              color: "var(--fg)",
            }}
          >
            <option value="pyodide">Browser Python (Pyodide - Instant)</option>
            <option value="colab">Google Colab Runtime (CPU/GPU/TPU)</option>
          </select>

          {colabSpecs.length > 0 && (
            <select
              aria-label="Colab hardware accelerator"
              value={selectedSpecId}
              onChange={(e) => setSelectedSpecId(e.target.value)}
              className="h-7 rounded border px-1.5 text-[10px] outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
                color: "var(--fg)",
              }}
            >
              {colabSpecs.map((spec) => (
                <option key={spec.id} value={spec.id}>
                  {spec.displayName} {spec.accelerator ? `(${spec.accelerator})` : ""}
                </option>
              ))}
            </select>
          )}

          <span
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 capitalize"
            style={{
              borderColor:
                engine === "colab" && colabStatus === "connected"
                  ? "var(--accent)"
                  : "var(--border)",
              color:
                engine === "colab" && colabStatus === "connected"
                  ? "var(--accent)"
                  : "var(--fg-muted)",
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor:
                  engine === "colab" && colabStatus === "connected"
                    ? "var(--accent)"
                    : colabStatus === "provisioning"
                      ? "#f59e0b"
                      : "var(--fg-subtle)",
              }}
            />
            {engine === "pyodide" ? pyodideStatus : colabStatus}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {colabStatus !== "connected" ? (
            <button
              type="button"
              onClick={() => void handleConnectColab()}
              className="inline-flex h-7 items-center gap-1 rounded border px-2 font-medium hover:opacity-90"
              style={{
                borderColor: "var(--fg)",
                backgroundColor: "var(--fg)",
                color: "var(--bg)",
              }}
            >
              <Zap className="h-3 w-3" />
              Connect Google Colab
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleDisconnectColab(false)}
              className="inline-flex h-7 items-center gap-1 rounded border px-2 hover:opacity-90"
              style={{
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }}
            >
              <Unplug className="h-3 w-3" />
              Disconnect
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleRestartSession()}
            title="Restart Session"
            className="inline-flex h-7 items-center gap-1 rounded border px-1.5 hover:opacity-90"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)", color: "var(--fg-muted)" }}
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={handleExportIpynb}
            title="Export .ipynb"
            className="inline-flex h-7 items-center gap-1 rounded border px-1.5 hover:opacity-90"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)", color: "var(--fg-muted)" }}
          >
            <Download className="h-3 w-3" />
            <span className="hidden xl:inline">.ipynb</span>
          </button>

          <a
            href="https://colab.research.google.com/#create=true"
            target="_blank"
            rel="noopener noreferrer"
            title="Open in Full Colab Tab"
            className="inline-flex h-7 items-center gap-1 rounded border px-1.5 hover:opacity-90"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)", color: "var(--fg-muted)" }}
          >
            <ExternalLink className="h-3 w-3" />
            <span className="hidden xl:inline">Colab</span>
          </a>
        </div>
      </div>

      {/* Inline Warnings / Colab OAuth Configuration Error */}
      {colabError && (
        <div
          className="flex items-start gap-2 border-b px-3 py-2 text-[11px]"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "rgba(239, 68, 68, 0.08)",
            color: "var(--danger)",
          }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{colabError}</span>
        </div>
      )}

      {gpuWarningLib && engine === "pyodide" && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-[11px]"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "rgba(245, 158, 11, 0.1)",
            color: isDark ? "#fcd34d" : "#92400e",
          }}
        >
          <span>
            Detected <code className="font-mono font-semibold">{gpuWarningLib}</code> — Requires GPU / full Python environment.
          </span>
          <button
            type="button"
            onClick={() => void handleConnectColab()}
            className="rounded border px-2 py-0.5 font-mono text-[10px] font-semibold"
            style={{ borderColor: "currentColor" }}
          >
            Connect your Google Colab runtime
          </button>
        </div>
      )}

      {idleWarning && colabStatus === "connected" && (
        <div
          className="border-b px-3 py-1.5 text-[11px]"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "rgba(245, 158, 11, 0.12)",
            color: isDark ? "#fcd34d" : "#92400e",
          }}
        >
          Idle timeout warning (~90 min): run a cell or export your `.ipynb` soon to preserve state.
        </div>
      )}

      {/* Notebook Header Actions */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-1.5 font-mono text-[10px]"
        style={{ borderColor: "var(--border)", color: "var(--fg-subtle)" }}
      >
        <span className="truncate font-medium" style={{ color: "var(--fg-muted)" }}>
          {title}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => addCell("code")}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:opacity-90"
            style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
          >
            <Plus className="h-3 w-3" /> Code
          </button>
          <button
            type="button"
            onClick={() => addCell("markdown")}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:opacity-90"
            style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
          >
            <Plus className="h-3 w-3" /> MD
          </button>
          <button
            type="button"
            onClick={() => {
              setCells(starterCells);
              setExecCounter(1);
            }}
            className="rounded border px-1.5 py-0.5 hover:opacity-90"
            style={{ borderColor: "var(--border)", color: "var(--fg-subtle)" }}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Scrollable Cells List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {cells.map((cell, idx) => {
          const isRunning = runningCellId === cell.id;
          const isMdEditing = cell.cell_type === "markdown" && editingMarkdownId === cell.id;
          return (
            <div
              key={cell.id}
              className="rounded border overflow-hidden"
              style={{
                borderColor: isRunning ? "var(--accent)" : "var(--border)",
                backgroundColor: "var(--bg)",
              }}
            >
              <div
                className="flex items-center justify-between gap-2 border-b px-2 py-1 font-mono text-[10px]"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
              >
                <div className="flex items-center gap-2">
                  {cell.cell_type === "code" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => executeCell(cell.id)}
                        title="Run cell (Shift+Enter)"
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-semibold hover:opacity-90"
                        style={{
                          borderColor: "var(--border-strong)",
                          backgroundColor: "var(--surface-2)",
                          color: "var(--fg)",
                        }}
                      >
                        <Play className="h-2.5 w-2.5" />
                        Run
                      </button>
                      <span className="tabular" style={{ color: "var(--fg-subtle)" }}>
                        [{isRunning ? "*" : (cell.execution_count ?? " ")}]
                      </span>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingMarkdownId(isMdEditing ? null : cell.id)
                      }
                      className="rounded border px-1.5 py-0.5"
                      style={{ borderColor: "var(--border)", color: "var(--fg-muted)" }}
                    >
                      {isMdEditing ? "Preview MD" : "Edit MD"}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1" style={{ color: "var(--fg-subtle)" }}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveCell(idx, -1)}
                    aria-label="Move cell up"
                    className="p-0.5 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === cells.length - 1}
                    onClick={() => moveCell(idx, 1)}
                    aria-label="Move cell down"
                    className="p-0.5 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCell(cell.id)}
                    aria-label="Delete cell"
                    className="p-0.5 hover:text-red-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {cell.cell_type === "markdown" && !isMdEditing ? (
                <div
                  className="p-3 text-xs leading-relaxed cursor-text"
                  onDoubleClick={() => setEditingMarkdownId(cell.id)}
                  dangerouslySetInnerHTML={{ __html: renderMarkdownCell(cell.source) }}
                />
              ) : (
                <CodeEditor
                  value={cell.source}
                  language={cell.cell_type === "code" ? "python" : "markdown"}
                  isDark={isDark}
                  onChange={(next) => updateCellSource(cell.id, next)}
                  onExecute={() => executeCell(cell.id)}
                />
              )}

              {/* Rich Outputs */}
              {cell.outputs.length > 0 && (
                <div
                  className="border-t p-2.5 space-y-2 text-[11px] font-mono"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
                >
                  {cell.outputs.map((out, oIdx) => {
                    if (out.output_type === "stream") {
                      return (
                        <pre
                          key={oIdx}
                          className="whitespace-pre-wrap break-words"
                          style={{
                            color: out.name === "stderr" ? "#f59e0b" : "var(--fg)",
                          }}
                        >
                          {out.text}
                        </pre>
                      );
                    }
                    if (out.output_type === "error") {
                      return (
                        <div
                          key={oIdx}
                          className="rounded border-l-2 p-2 whitespace-pre-wrap break-words"
                          style={{
                            borderColor: "var(--danger)",
                            backgroundColor: "rgba(239, 68, 68, 0.08)",
                            color: "var(--danger)",
                          }}
                        >
                          <div className="font-semibold">
                            {out.ename}: {out.evalue}
                          </div>
                          {out.traceback.length > 0 && (
                            <pre className="mt-1 text-[10px] opacity-90 whitespace-pre-wrap">
                              {out.traceback.join("\n")}
                            </pre>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div key={oIdx} className="space-y-1.5">
                        {out.data["image/png"] && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={`data:image/png;base64,${out.data["image/png"]}`}
                            alt="Matplotlib output"
                            className="max-w-full rounded border bg-white p-1"
                            style={{ borderColor: "var(--border)" }}
                          />
                        )}
                        {out.data["text/html"] ? (
                          <div
                            className="overflow-x-auto text-[11px]"
                            dangerouslySetInnerHTML={{
                              __html: sanitizeOutputHtml(out.data["text/html"]),
                            }}
                          />
                        ) : (
                          out.data["text/plain"] &&
                          !out.data["image/png"] && (
                            <pre className="whitespace-pre-wrap break-words" style={{ color: "var(--fg-muted)" }}>
                              {out.data["text/plain"]}
                            </pre>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
