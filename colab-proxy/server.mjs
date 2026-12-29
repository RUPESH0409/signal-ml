/**
 * Stateless Google Colab API + Jupyter Kernel WebSocket Bridge for SignalML.
 *
 * Security guarantees:
 * - Zero database, zero disk storage, zero logging of OAuth or Colab proxy tokens.
 * - Forwards caller's short-lived Google Bearer token directly to colaboratory.googleapis.com.
 * - Injects `X-Colab-Runtime-Proxy-Token` server-side for Jupyter REST and WebSocket channels.
 *
 * Endpoints:
 *   GET    /api/colab/health
 *   POST   /api/colab/oauth/token                     (PKCE / Auth Code exchange using GOOGLE_CLIENT_SECRET)
 *   GET    /api/colab/specs                           (proxies v1beta/runtimespecs)
 *   GET    /api/colab/runtimes                        (proxies v1beta/runtimes)
 *   POST   /api/colab/runtimes                        (creates runtime & polls LRO until ready)
 *   GET    /api/colab/runtimes/:id                    (fetches / refreshes connectionInfo)
 *   DELETE /api/colab/runtimes/:id                    (terminates runtime)
 *   ALL    /api/colab/jupyter/:runtimeId/*            (REST bridge: /api/kernels, /api/sessions, /api/contents)
 *   WS     /api/colab/ws?runtimeId=...&kernelId=...   (WebSocket bridge injecting proxy token; token via Sec-WebSocket-Protocol)
 */

import http from "node:http";
import { URL } from "node:url";
import { WebSocket, WebSocketServer } from "ws";

const PORT = Number(process.env.PORT || 8787);
const COLAB_BASE = "https://colaboratory.googleapis.com/v1beta";
const QUOTA_PROJECT = process.env.GOOGLE_CLOUD_QUOTA_PROJECT || "";
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "https://signalml.one9x.app,http://localhost:3000,http://127.0.0.1:3000")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

function corsHeaders(req) {
  const origin = req.headers.origin || "";
  const allowed = ALLOWED_ORIGINS.includes("*") || ALLOWED_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin || "*" : ALLOWED_ORIGINS[0] || "",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function sendJson(req, res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    ...corsHeaders(req),
  });
  res.end(payload);
}

function colabHeaders(bearer) {
  const headers = {
    Authorization: bearer,
    "Content-Type": "application/json",
  };
  if (QUOTA_PROJECT) headers["x-goog-user-project"] = QUOTA_PROJECT;
  return headers;
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf-8");
}

async function fetchRuntimeConnection(runtimeId, bearer) {
  const resp = await fetch(`${COLAB_BASE}/runtimes/${encodeURIComponent(runtimeId)}`, {
    headers: colabHeaders(bearer),
  });
  if (!resp.ok) {
    throw new Error(`Colab runtime lookup failed (${resp.status})`);
  }
  const data = await resp.json();
  if (!data?.connectionInfo?.url || !data?.connectionInfo?.token) {
    throw new Error("Runtime connectionInfo missing from Colab API response");
  }
  return data.connectionInfo;
}

async function pollOperation(operationName, bearer, maxWaitMs = 120_000) {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    const resp = await fetch(`${COLAB_BASE}/${operationName.replace(/^\/+/, "")}`, {
      headers: colabHeaders(bearer),
    });
    if (!resp.ok) {
      throw new Error(`Operation poll failed (${resp.status})`);
    }
    const op = await resp.json();
    if (op.done) {
      if (op.error) throw new Error(op.error.message || "Colab runtime creation failed");
      return op.response || op;
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error("Timed out waiting for Colab runtime provisioning");
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(req));
      res.end();
      return;
    }

    const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = parsed.pathname;

    if (pathname === "/api/colab/health") {
      sendJson(req, res, 200, {
        ok: true,
        oauthConfigured: Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET),
        quotaProjectConfigured: Boolean(QUOTA_PROJECT),
      });
      return;
    }

    // OAuth 2.0 Authorization Code + PKCE exchange (stateless, never logs code or tokens)
    if (pathname === "/api/colab/oauth/token" && req.method === "POST") {
      if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
        sendJson(req, res, 503, {
          error: "Colab OAuth is not configured on this proxy (missing NEXT_PUBLIC_GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET).",
        });
        return;
      }
      const body = JSON.parse((await readBody(req)) || "{}");
      const params = new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        code: String(body.code || ""),
        code_verifier: String(body.code_verifier || ""),
        redirect_uri: String(body.redirect_uri || ""),
        grant_type: "authorization_code",
      });
      const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      const tokenData = await tokenResp.json();
      sendJson(req, res, tokenResp.status, tokenData);
      return;
    }

    const bearer = req.headers.authorization || "";
    if (!bearer.startsWith("Bearer ")) {
      sendJson(req, res, 401, { error: "Missing Google OAuth Bearer token" });
      return;
    }

    if (pathname === "/api/colab/specs" && req.method === "GET") {
      const resp = await fetch(`${COLAB_BASE}/runtimespecs`, { headers: colabHeaders(bearer) });
      const data = await resp.json();
      sendJson(req, res, resp.status, data);
      return;
    }

    if (pathname === "/api/colab/runtimes" && req.method === "GET") {
      const resp = await fetch(`${COLAB_BASE}/runtimes`, { headers: colabHeaders(bearer) });
      const data = await resp.json();
      sendJson(req, res, resp.status, data);
      return;
    }

    if (pathname === "/api/colab/runtimes" && req.method === "POST") {
      const rawBody = await readBody(req);
      const resp = await fetch(`${COLAB_BASE}/runtimes`, {
        method: "POST",
        headers: colabHeaders(bearer),
        body: rawBody || "{}",
      });
      const data = await resp.json();
      if (!resp.ok) {
        sendJson(req, res, resp.status, data);
        return;
      }
      // If Colab returns a long-running Operation, poll until ready
      if (data.name && data.done === undefined) {
        const runtime = await pollOperation(data.name, bearer);
        sendJson(req, res, 200, runtime);
        return;
      }
      sendJson(req, res, 200, data);
      return;
    }

    const runtimeMatch = pathname.match(/^\/api\/colab\/runtimes\/([^/]+)$/);
    if (runtimeMatch) {
      const runtimeId = decodeURIComponent(runtimeMatch[1]);
      if (req.method === "GET") {
        const resp = await fetch(`${COLAB_BASE}/runtimes/${encodeURIComponent(runtimeId)}`, {
          headers: colabHeaders(bearer),
        });
        const data = await resp.json();
        sendJson(req, res, resp.status, data);
        return;
      }
      if (req.method === "DELETE") {
        const resp = await fetch(`${COLAB_BASE}/runtimes/${encodeURIComponent(runtimeId)}`, {
          method: "DELETE",
          headers: colabHeaders(bearer),
        });
        if (resp.status === 204) {
          res.writeHead(204, corsHeaders(req));
          res.end();
          return;
        }
        const data = await resp.text();
        res.writeHead(resp.status, { "Content-Type": "application/json", ...corsHeaders(req) });
        res.end(data || "{}");
        return;
      }
    }

    // Jupyter REST Bridge: /api/colab/jupyter/:runtimeId/api/(kernels|sessions|contents)...
    const jupMatch = pathname.match(/^\/api\/colab\/jupyter\/([^/]+)(\/api\/(?:kernels|sessions|contents).*)$/);
    if (jupMatch) {
      const runtimeId = decodeURIComponent(jupMatch[1]);
      const jupyterPath = jupMatch[2] + parsed.search;
      const conn = await fetchRuntimeConnection(runtimeId, bearer);
      const targetUrl = `${conn.url.replace(/\/$/, "")}${jupyterPath}`;
      const body = ["GET", "HEAD"].includes(req.method || "GET") ? undefined : await readBody(req);
      const upstream = await fetch(targetUrl, {
        method: req.method,
        headers: {
          "Content-Type": req.headers["content-type"] || "application/json",
          "X-Colab-Runtime-Proxy-Token": conn.token,
        },
        body,
      });
      const text = await upstream.text();
      res.writeHead(upstream.status, {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        ...corsHeaders(req),
      });
      res.end(text);
      return;
    }

    sendJson(req, res, 404, { error: "Not found" });
  } catch (err) {
    sendJson(req, res, 502, {
      error: err instanceof Error ? err.message : "Proxy error",
    });
  }
});

// WebSocket Bridge: injects X-Colab-Runtime-Proxy-Token server-side
// Bearer token is passed via Sec-WebSocket-Protocol ("signalml-bearer,<base64url-token>")
const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", async (req, socket, head) => {
  try {
    const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (parsed.pathname !== "/api/colab/ws") {
      socket.destroy();
      return;
    }
    const runtimeId = parsed.searchParams.get("runtimeId") || "";
    const kernelId = parsed.searchParams.get("kernelId") || "";
    const protocols = String(req.headers["sec-websocket-protocol"] || "")
      .split(",")
      .map((s) => s.trim());
    const bearerProto = protocols.find((p) => p.startsWith("bearer."));
    if (!runtimeId || !kernelId || !bearerProto) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }
    const rawToken = Buffer.from(bearerProto.slice("bearer.".length), "base64url").toString("utf-8");
    const conn = await fetchRuntimeConnection(runtimeId, `Bearer ${rawToken}`);
    const wsUrl = `${conn.url.replace(/^http/, "ws").replace(/\/$/, "")}/api/kernels/${encodeURIComponent(kernelId)}/channels`;

    wss.handleUpgrade(req, socket, head, (clientWs) => {
      const upstream = new WebSocket(wsUrl, {
        headers: {
          "X-Colab-Runtime-Proxy-Token": conn.token,
        },
      });
      clientWs.on("message", (data, isBinary) => {
        if (upstream.readyState === WebSocket.OPEN) upstream.send(data, { binary: isBinary });
      });
      upstream.on("message", (data, isBinary) => {
        if (clientWs.readyState === WebSocket.OPEN) clientWs.send(data, { binary: isBinary });
      });
      const closeBoth = () => {
        try { clientWs.close(); } catch {}
        try { upstream.close(); } catch {}
      };
      clientWs.on("close", closeBoth);
      upstream.on("close", closeBoth);
      upstream.on("error", closeBoth);
      clientWs.on("error", closeBoth);
    });
  } catch {
    socket.destroy();
  }
});

server.listen(PORT, () => {
  process.stdout.write(`SignalML stateless Colab proxy listening on :${PORT}\n`);
});
