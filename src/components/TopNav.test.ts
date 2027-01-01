import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const OUT_DIR = path.resolve(import.meta.dirname, "../../out");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

interface LayoutMetrics {
  innerWidth: number;
  scrollWidth: number;
  headerHeight: number;
  brandRect: Box | null;
  navLinks: Array<{ text: string; rect: Box }>;
  buttons: Array<{ label: string; rect: Box }>;
}

function rectsOverlap(a: Box, b: Box): boolean {
  return (
    a.right > b.left + 0.5 &&
    a.left < b.right - 0.5 &&
    a.bottom > b.top + 0.5 &&
    a.top < b.bottom - 0.5
  );
}

function findBrowser(): string | null {
  const envBin = process.env.CHROME_BIN || process.env.EDGE_BIN;
  if (envBin && fs.existsSync(envBin)) return envBin;

  const candidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function startStaticServer(): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      let filePath = path.join(OUT_DIR, urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!fs.existsSync(filePath)) {
        filePath = path.join(OUT_DIR, "404.html");
        res.statusCode = 404;
      }
      if (!fs.existsSync(filePath)) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath);
      res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        throw new Error("Expected TCP server address");
      }
      resolve({ server, port: addr.port });
    });
  });
}

async function waitForJson<T>(url: string, timeoutMs = 15000): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return (await r.json()) as T;
    } catch {
      // browser debugging port may still be starting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  private ws: WebSocket;
  private nextId = 0;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (reason?: unknown) => void }
  >();
  private ready: Promise<void>;

  constructor(wsUrl: string) {
    this.ws = new WebSocket(wsUrl);
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (err) => reject(err));
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data)) as {
        id?: number;
        result?: unknown;
        error?: unknown;
      };
      if (msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (entry) {
          if (msg.error) entry.reject(new Error(JSON.stringify(msg.error)));
          else entry.resolve(msg.result);
        }
      }
    });
  }

  async send<T = unknown>(
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    await this.ready;
    const id = ++this.nextId;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close(): void {
    this.ws.close();
  }
}

test("TopNav does not overflow or overlap controls across mobile, tablet, and desktop", async (t) => {
  const browserPath = findBrowser();
  if (!browserPath) {
    t.skip("No Chromium/Edge binary found for rendered layout verification");
    return;
  }
  assert.ok(
    fs.existsSync(path.join(OUT_DIR, "index.html")),
    "Static export missing at out/. Run `npm run build` before this test.",
  );

  const { server, port } = await startStaticServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "signalml-topnav-"));
  const debugPort = 9300 + Math.floor(Math.random() * 400);
  const proc = spawn(
    browserPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    await waitForJson(`http://127.0.0.1:${debugPort}/json/version`);
    const target = await waitForJson<{ webSocketDebuggerUrl: string }>(
      `http://127.0.0.1:${debugPort}/json/new?about:blank`,
    ).catch(async () => {
      const r = await fetch(
        `http://127.0.0.1:${debugPort}/json/new?about:blank`,
        { method: "PUT" },
      );
      return (await r.json()) as { webSocketDebuggerUrl: string };
    });

    const cdp = new CdpClient(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const routes = [
      "/",
      "/roadmap/",
      "/library/",
      "/data/",
      "/watch/?v=kCc8FmEb1nY",
    ];
    const viewports = [
      { width: 375, height: 812, mobile: true },
      { width: 390, height: 844, mobile: true },
      { width: 640, height: 800, mobile: false },
      { width: 768, height: 800, mobile: false },
      { width: 1280, height: 720, mobile: false },
    ];

    const failures: string[] = [];

    for (const vp of viewports) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.mobile,
      });

      for (const route of routes) {
        await cdp.send("Page.navigate", {
          url: `http://127.0.0.1:${port}${route}`,
        });
        await new Promise((r) => setTimeout(r, 400));

        const evalRes = await cdp.send<{ result: { value: LayoutMetrics } }>(
          "Runtime.evaluate",
          {
            returnByValue: true,
            expression: `(() => {
              const header = document.querySelector('header');
              const nav = header?.querySelector('nav');
              const navLinks = [...(nav?.querySelectorAll('a') || [])]
                .map(el => ({
                  text: (el.textContent || '').trim(),
                  rect: el.getBoundingClientRect().toJSON(),
                  display: getComputedStyle(el).display,
                }))
                .filter(x => x.display !== 'none' && x.rect.width > 0)
                .map(({ text, rect }) => ({ text, rect }));
              const buttons = [...(header?.querySelectorAll('button') || [])]
                .map(el => ({
                  label: el.getAttribute('aria-label') || el.getAttribute('title') || (el.textContent || '').trim(),
                  rect: el.getBoundingClientRect().toJSON(),
                  display: getComputedStyle(el).display,
                }))
                .filter(x => x.display !== 'none' && x.rect.width > 0)
                .map(({ label, rect }) => ({ label, rect }));
              const brandEl = [...(header?.querySelectorAll('a') || [])]
                .find(el => !nav?.contains(el));
              return {
                innerWidth: window.innerWidth,
                scrollWidth: document.documentElement.scrollWidth,
                headerHeight: Math.round(header?.getBoundingClientRect().height || 0),
                brandRect: brandEl ? brandEl.getBoundingClientRect().toJSON() : null,
                navLinks,
                buttons,
              };
            })()`,
          },
        );

        const m = evalRes.result.value;
        const ctx = `${vp.width}x${vp.height} ${route}`;

        if (m.scrollWidth > vp.width) {
          failures.push(
            `${ctx}: horizontal overflow (scrollWidth=${m.scrollWidth} > ${vp.width})`,
          );
        }

        for (const link of m.navLinks) {
          for (const btn of m.buttons) {
            if (rectsOverlap(link.rect, btn.rect)) {
              failures.push(`${ctx}: overlap ${link.text} <-> ${btn.label}`);
            }
          }
          if (m.brandRect && rectsOverlap(link.rect, m.brandRect)) {
            failures.push(`${ctx}: overlap ${link.text} <-> brand`);
          }
          if (link.rect.left < -0.5 || link.rect.right > vp.width + 0.5) {
            failures.push(
              `${ctx}: link "${link.text}" outside viewport [${Math.round(link.rect.left)}, ${Math.round(link.rect.right)}]`,
            );
          }
        }

        if (m.brandRect) {
          for (const btn of m.buttons) {
            if (rectsOverlap(m.brandRect, btn.rect)) {
              failures.push(`${ctx}: overlap brand <-> ${btn.label}`);
            }
          }
        }

        if (vp.width >= 1280 && m.headerHeight > 48) {
          failures.push(
            `${ctx}: desktop header taller than single row (${m.headerHeight}px > 48px)`,
          );
        }
      }
    }

    cdp.close();
    assert.deepEqual(failures, []);
  } finally {
    proc.kill();
    server.closeAllConnections();
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Windows may briefly retain temp profile locks
    }
  }
});
