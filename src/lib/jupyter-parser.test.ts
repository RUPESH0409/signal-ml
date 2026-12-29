import assert from "node:assert/strict";
import test from "node:test";
import {
  detectGpuLibraryImport,
  parseJupyterMessage,
  sanitizeOutputHtml,
  serializeToIpynb,
} from "./jupyter-parser.ts";

test("parses stream stdout and stderr messages and strips ANSI codes", () => {
  const out = parseJupyterMessage({
    header: { msg_type: "stream" },
    content: { name: "stdout", text: "\u001b[32mhello\u001b[0m\n" },
  });
  assert.deepEqual(out, {
    output_type: "stream",
    name: "stdout",
    text: "hello\n",
  });

  const err = parseJupyterMessage({
    header: { msg_type: "stream" },
    content: { name: "stderr", text: ["warn: ", "shape mismatch"] },
  });
  assert.deepEqual(err, {
    output_type: "stream",
    name: "stderr",
    text: "warn: shape mismatch",
  });
});

test("parses execute_result with text/plain and text/html DataFrame", () => {
  const res = parseJupyterMessage(
    JSON.stringify({
      header: { msg_type: "execute_result" },
      content: {
        execution_count: 3,
        data: {
          "text/plain": "   a\n0  1",
          "text/html": "<table><tr><td>1</td></tr></table>",
        },
      },
    }),
  );
  assert.deepEqual(res, {
    output_type: "execute_result",
    execution_count: 3,
    data: {
      "text/plain": "   a\n0  1",
      "text/html": "<table><tr><td>1</td></tr></table>",
    },
  });
});

test("parses display_data PNG image and strips whitespace", () => {
  const res = parseJupyterMessage({
    header: { msg_type: "display_data" },
    content: {
      data: {
        "image/png": "iVBORw0KGgo=\n  AAAA",
        "text/plain": "<Figure size 640x480>",
      },
    },
  });
  assert.deepEqual(res, {
    output_type: "display_data",
    execution_count: null,
    data: {
      "image/png": "iVBORw0KGgo=AAAA",
      "text/plain": "<Figure size 640x480>",
    },
  });
});

test("parses error traceback messages and strips ANSI escape sequences", () => {
  const res = parseJupyterMessage({
    header: { msg_type: "error" },
    content: {
      ename: "ValueError",
      evalue: "\u001b[31mbad shape\u001b[0m",
      traceback: ["Traceback (most recent call last):", "\u001b[31mValueError: bad shape\u001b[0m"],
    },
  });
  assert.deepEqual(res, {
    output_type: "error",
    ename: "ValueError",
    evalue: "bad shape",
    traceback: ["Traceback (most recent call last):", "ValueError: bad shape"],
  });
});

test("ignores non-output lifecycle messages and invalid JSON", () => {
  assert.equal(parseJupyterMessage({ header: { msg_type: "status" } }), null);
  assert.equal(parseJupyterMessage("{not-json"), null);
});

test("detects GPU/DL library imports for Pyodide banner", () => {
  assert.equal(detectGpuLibraryImport("import torch\nprint(torch.__version__)"), "torch");
  assert.equal(detectGpuLibraryImport("from transformers import AutoModel"), "transformers");
  assert.equal(detectGpuLibraryImport("import numpy as np\nimport pandas as pd"), null);
});

test("sanitizes HTML outputs and serializes valid nbformat v4.5 ipynb", () => {
  assert.equal(
    sanitizeOutputHtml('<div onclick="evil()">ok</div><script>alert(1)</script>'),
    "<div>ok</div>",
  );
  const raw = serializeToIpynb({
    video_id: "kCc8FmEb1nY",
    title: "Test NB",
    updatedAt: "2026-12-30T00:00:00Z",
    cells: [
      { id: "c1", cell_type: "markdown", source: "# Notes", execution_count: null, outputs: [] },
      {
        id: "c2",
        cell_type: "code",
        source: "print(1 + 1)",
        execution_count: 1,
        outputs: [{ output_type: "stream", name: "stdout", text: "2\n" }],
      },
    ],
  });
  const parsed = JSON.parse(raw);
  assert.equal(parsed.nbformat, 4);
  assert.equal(parsed.nbformat_minor, 5);
  assert.equal(parsed.cells.length, 2);
});
