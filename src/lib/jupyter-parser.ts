export type NotebookCellType = "code" | "markdown";

export type CellOutput =
  | {
      output_type: "stream";
      name: "stdout" | "stderr";
      text: string;
    }
  | {
      output_type: "execute_result" | "display_data";
      data: {
        "text/plain"?: string;
        "text/html"?: string;
        "image/png"?: string;
      };
      execution_count?: number | null;
    }
  | {
      output_type: "error";
      ename: string;
      evalue: string;
      traceback: string[];
    };

export interface NotebookCell {
  id: string;
  cell_type: NotebookCellType;
  source: string;
  execution_count: number | null;
  outputs: CellOutput[];
}

export interface NotebookDocument {
  video_id: string;
  title: string;
  cells: NotebookCell[];
  updatedAt: string;
}

export interface JupyterMessage {
  header?: {
    msg_type?: string;
    msg_id?: string;
  };
  parent_header?: {
    msg_id?: string;
  };
  content?: Record<string, unknown>;
}

const ANSI_RE = /\u001b\[[0-9;]*[A-Za-z]/g;

export function stripAnsi(text: string): string {
  return (text || "").replace(ANSI_RE, "");
}

function normalizeText(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((v) => String(v)).join("");
  return value == null ? "" : String(value);
}

/**
 * Parse a raw Jupyter kernel WebSocket message into a SignalML CellOutput.
 * Handles `stream`, `execute_result`, `display_data` (plain, html, png), and `error`.
 * Returns `null` for non-output lifecycle messages (e.g. `status`, `execute_input`).
 */
export function parseJupyterMessage(raw: string | JupyterMessage): CellOutput | null {
  let msg: JupyterMessage;
  try {
    msg = typeof raw === "string" ? (JSON.parse(raw) as JupyterMessage) : raw;
  } catch {
    return null;
  }
  const msgType = msg.header?.msg_type;
  const content = msg.content ?? {};

  if (msgType === "stream") {
    const name = content.name === "stderr" ? "stderr" : "stdout";
    return {
      output_type: "stream",
      name,
      text: stripAnsi(normalizeText(content.text)),
    };
  }

  if (msgType === "execute_result" || msgType === "display_data") {
    const rawData = (content.data ?? {}) as Record<string, unknown>;
    const data: {
      "text/plain"?: string;
      "text/html"?: string;
      "image/png"?: string;
    } = {};

    if (rawData["text/plain"] != null) {
      data["text/plain"] = stripAnsi(normalizeText(rawData["text/plain"]));
    }
    if (rawData["text/html"] != null) {
      data["text/html"] = normalizeText(rawData["text/html"]);
    }
    if (rawData["image/png"] != null) {
      const png = normalizeText(rawData["image/png"]).replace(/\s+/g, "");
      if (png) data["image/png"] = png;
    }
    if (
      data["text/plain"] === undefined &&
      data["text/html"] === undefined &&
      data["image/png"] === undefined
    ) {
      return null;
    }
    return {
      output_type: msgType,
      data,
      execution_count:
        typeof content.execution_count === "number" ? content.execution_count : null,
    };
  }

  if (msgType === "error") {
    const tb = Array.isArray(content.traceback)
      ? content.traceback.map((line) => stripAnsi(String(line)))
      : [];
    return {
      output_type: "error",
      ename: String(content.ename ?? "Error"),
      evalue: stripAnsi(String(content.evalue ?? "")),
      traceback: tb,
    };
  }

  return null;
}

/**
 * Strip dangerous script/event handlers from HTML outputs (e.g. pandas DataFrames).
 */
export function sanitizeOutputHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

const GPU_IMPORT_RE = /^\s*(?:import|from)\s+(torch|transformers|jax|flax|vllm|bitsandbytes|deepspeed|accelerate|trl)\b/m;

export function detectGpuLibraryImport(code: string): string | null {
  const match = GPU_IMPORT_RE.exec(code);
  return match ? match[1] : null;
}

/**
 * Export SignalML cells as a valid Jupyter nbformat v4.5 `.ipynb` JSON string.
 */
export function serializeToIpynb(doc: NotebookDocument): string {
  const nb = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        display_name: "Python 3",
        language: "python",
        name: "python3",
      },
      language_info: {
        name: "python",
        version: "3.11",
      },
      signalml: {
        video_id: doc.video_id,
        title: doc.title,
      },
    },
    cells: doc.cells.map((cell) => {
      const lines = cell.source.split("\n").map((line, i, arr) =>
        i < arr.length - 1 ? `${line}\n` : line,
      );
      if (cell.cell_type === "markdown") {
        return {
          id: cell.id,
          cell_type: "markdown",
          metadata: {},
          source: lines,
        };
      }
      return {
        id: cell.id,
        cell_type: "code",
        metadata: {},
        execution_count: cell.execution_count,
        source: lines,
        outputs: cell.outputs.map((out) => {
          if (out.output_type === "stream") {
            return {
              output_type: "stream",
              name: out.name,
              text: out.text,
            };
          }
          if (out.output_type === "error") {
            return {
              output_type: "error",
              ename: out.ename,
              evalue: out.evalue,
              traceback: out.traceback,
            };
          }
          return {
            output_type: out.output_type,
            data: out.data,
            metadata: {},
            ...(out.output_type === "execute_result"
              ? { execution_count: out.execution_count ?? null }
              : {}),
          };
        }),
      };
    }),
  };
  return JSON.stringify(nb, null, 2);
}
