"use client";

/**
 * Standalone Google OAuth 2.0 PKCE + Colab API client.
 * - Requests ONLY `https://www.googleapis.com/auth/colaboratory`.
 * - Stores short-lived access token strictly in memory / sessionStorage (never localStorage).
 * - Cleared cleanly on disconnect.
 */

export const COLAB_SCOPE = "https://www.googleapis.com/auth/colaboratory";
const SESSION_TOKEN_KEY = "signalml_colab_oauth_session";
const PKCE_VERIFIER_KEY = "signalml_colab_pkce_verifier";

export interface ColabRuntimeSpec {
  id: string;
  displayName: string;
  accelerator?: string;
  variant?: string;
}

export interface ColabConnectionInfo {
  url: string;
  token: string;
  expireTime?: string;
}

export interface ColabRuntime {
  id: string;
  name?: string;
  runtimeSpec?: { id?: string; accelerator?: string };
  state?: string;
  connectionInfo?: ColabConnectionInfo;
}

export function getColabEnvConfig(): {
  clientId: string;
  proxyUrl: string;
  configured: boolean;
  missingReason: string | null;
} {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
  const proxyUrl = (process.env.NEXT_PUBLIC_COLAB_PROXY_URL ?? "").replace(/\/$/, "");
  if (!clientId) {
    return {
      clientId,
      proxyUrl,
      configured: false,
      missingReason:
        "NEXT_PUBLIC_GOOGLE_CLIENT_ID is not configured. Copy .env.example and set your Google OAuth Client ID + stateless colab-proxy URL.",
    };
  }
  if (!proxyUrl) {
    return {
      clientId,
      proxyUrl,
      configured: false,
      missingReason:
        "NEXT_PUBLIC_COLAB_PROXY_URL is not configured. Run `node colab-proxy/server.mjs` locally (or deploy it to a WebSocket-capable host) and point NEXT_PUBLIC_COLAB_PROXY_URL to it.",
    };
  }
  return { clientId, proxyUrl, configured: true, missingReason: null };
}

export function readSessionAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token: string; expiresAt: number };
    if (Date.now() >= parsed.expiresAt) {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export function storeSessionAccessToken(token: string, expiresInSec = 3600): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(
    SESSION_TOKEN_KEY,
    JSON.stringify({ token, expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000 }),
  );
}

export function clearSessionAccessToken(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  window.sessionStorage.removeItem(PKCE_VERIFIER_KEY);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let str = "";
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function buildColabOAuthUrl(): Promise<string> {
  const { clientId } = getColabEnvConfig();
  if (!clientId) {
    throw new Error("NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set.");
  }
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = base64UrlEncode(verifierBytes);
  const challengeBuf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const challenge = base64UrlEncode(new Uint8Array(challengeBuf));

  window.sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: COLAB_SCOPE,
    code_challenge: challenge,
    code_challenge_method: "S256",
    access_type: "online",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeOAuthCodeIfPresent(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) return null;

  const { proxyUrl } = getColabEnvConfig();
  const verifier = window.sessionStorage.getItem(PKCE_VERIFIER_KEY) ?? "";
  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  if (!proxyUrl || !verifier) return null;

  const resp = await fetch(`${proxyUrl}/api/colab/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, code_verifier: verifier, redirect_uri: redirectUri }),
  });
  // Clean URL immediately
  window.history.replaceState(window.history.state, "", window.location.pathname);
  window.sessionStorage.removeItem(PKCE_VERIFIER_KEY);
  if (!resp.ok) {
    throw new Error(`OAuth token exchange failed (${resp.status})`);
  }
  const data = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("No access_token returned by OAuth exchange");
  storeSessionAccessToken(data.access_token, data.expires_in ?? 3600);
  return data.access_token;
}

export async function fetchColabSpecs(token: string): Promise<ColabRuntimeSpec[]> {
  const { proxyUrl } = getColabEnvConfig();
  const resp = await fetch(`${proxyUrl}/api/colab/specs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`Failed to fetch Colab runtime specs (${resp.status})`);
  const data = (await resp.json()) as { runtimeSpecs?: ColabRuntimeSpec[] };
  return data.runtimeSpecs ?? [];
}

export async function listColabRuntimes(token: string): Promise<ColabRuntime[]> {
  const { proxyUrl } = getColabEnvConfig();
  const resp = await fetch(`${proxyUrl}/api/colab/runtimes`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`Failed to list active Colab runtimes (${resp.status})`);
  const data = (await resp.json()) as { runtimes?: ColabRuntime[] };
  return data.runtimes ?? [];
}

export async function createColabRuntime(
  token: string,
  runtimeSpecId: string,
): Promise<ColabRuntime> {
  const { proxyUrl } = getColabEnvConfig();
  const resp = await fetch(`${proxyUrl}/api/colab/runtimes`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ runtimeSpec: { id: runtimeSpecId } }),
  });
  if (!resp.ok) throw new Error(`Failed to provision Colab runtime (${resp.status})`);
  return (await resp.json()) as ColabRuntime;
}

export async function refreshColabRuntime(
  token: string,
  runtimeId: string,
): Promise<ColabRuntime> {
  const { proxyUrl } = getColabEnvConfig();
  const resp = await fetch(`${proxyUrl}/api/colab/runtimes/${encodeURIComponent(runtimeId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`Failed to refresh Colab runtime token (${resp.status})`);
  return (await resp.json()) as ColabRuntime;
}

export async function deleteColabRuntime(token: string, runtimeId: string): Promise<void> {
  const { proxyUrl } = getColabEnvConfig();
  await fetch(`${proxyUrl}/api/colab/runtimes/${encodeURIComponent(runtimeId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createIsolatedJupyterSession(
  token: string,
  runtimeId: string,
  videoId: string,
): Promise<{ sessionId: string; kernelId: string }> {
  const { proxyUrl } = getColabEnvConfig();
  const resp = await fetch(
    `${proxyUrl}/api/colab/jupyter/${encodeURIComponent(runtimeId)}/api/sessions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path: `signalml-${videoId}.ipynb`,
        name: `signalml-${videoId}`,
        type: "notebook",
        kernel: { name: "python3" },
      }),
    },
  );
  if (!resp.ok) throw new Error(`Failed to open Jupyter session (${resp.status})`);
  const data = (await resp.json()) as { id: string; kernel: { id: string } };
  return { sessionId: data.id, kernelId: data.kernel.id };
}

export async function deleteJupyterSession(
  token: string,
  runtimeId: string,
  sessionId: string,
): Promise<void> {
  const { proxyUrl } = getColabEnvConfig();
  await fetch(
    `${proxyUrl}/api/colab/jupyter/${encodeURIComponent(runtimeId)}/api/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    },
  );
}

export async function restartJupyterKernel(
  token: string,
  runtimeId: string,
  kernelId: string,
): Promise<void> {
  const { proxyUrl } = getColabEnvConfig();
  const resp = await fetch(
    `${proxyUrl}/api/colab/jupyter/${encodeURIComponent(runtimeId)}/api/kernels/${encodeURIComponent(kernelId)}/restart`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!resp.ok) throw new Error(`Failed to restart kernel (${resp.status})`);
}

export function openColabKernelWebSocket(
  token: string,
  runtimeId: string,
  kernelId: string,
): WebSocket {
  const { proxyUrl } = getColabEnvConfig();
  const wsBase = proxyUrl.replace(/^http/, "ws");
  const encodedToken = btoa(token).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return new WebSocket(
    `${wsBase}/api/colab/ws?runtimeId=${encodeURIComponent(runtimeId)}&kernelId=${encodeURIComponent(kernelId)}`,
    ["signalml", `bearer.${encodedToken}`],
  );
}
