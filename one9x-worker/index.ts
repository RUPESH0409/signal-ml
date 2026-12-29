/**
 * Experimental One9x Worker (Beta) implementing the stateless /api/colab contract.
 *
 * NOTE: Per https://one9x.com/docs/workers.md, outbound fetch() to the internet
 * currently returns 502 ("calls to the internet are not open yet").
 * This worker lets you verify health, secrets wiring, and test immediately when
 * One9x opens outbound internet access. Zero tokens are logged or stored.
 */

interface WorkerEnv {
  NEXT_PUBLIC_GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_CLOUD_QUOTA_PROJECT?: string;
}

const COLAB_BASE = "https://colaboratory.googleapis.com/v1beta";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function colabHeaders(bearer: string, env: WorkerEnv): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: bearer,
    "Content-Type": "application/json",
  };
  if (env.GOOGLE_CLOUD_QUOTA_PROJECT) {
    headers["x-goog-user-project"] = env.GOOGLE_CLOUD_QUOTA_PROJECT;
  }
  return headers;
}

const worker = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/colab/health") {
      return json({
        ok: true,
        runtime: "one9x-worker-beta",
        oauthConfigured: Boolean(env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        quotaProjectConfigured: Boolean(env.GOOGLE_CLOUD_QUOTA_PROJECT),
      });
    }

    if (pathname === "/api/colab/probe") {
      try {
        const res = await fetch(`${COLAB_BASE}/runtimespecs`);
        return json({ outboundOpen: res.status !== 502, upstreamStatus: res.status });
      } catch (err) {
        return json({ outboundOpen: false, error: String(err) }, 502);
      }
    }

    if (pathname === "/api/colab/oauth/token" && request.method === "POST") {
      if (!env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        return json({ error: "Missing OAuth secrets on One9x site." }, 503);
      }
      const body = (await request.json()) as Record<string, string>;
      const params = new URLSearchParams({
        client_id: env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        code: body.code || "",
        code_verifier: body.code_verifier || "",
        redirect_uri: body.redirect_uri || "",
        grant_type: "authorization_code",
      });
      const resp = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params,
      });
      const text = await resp.text();
      return new Response(text, {
        status: resp.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    const bearer = request.headers.get("authorization") || "";
    if (!bearer.startsWith("Bearer ")) {
      return json({ error: "Missing Bearer token" }, 401);
    }

    if (pathname === "/api/colab/specs" && request.method === "GET") {
      const resp = await fetch(`${COLAB_BASE}/runtimespecs`, { headers: colabHeaders(bearer, env) });
      return new Response(await resp.text(), {
        status: resp.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (pathname === "/api/colab/runtimes" && request.method === "GET") {
      const resp = await fetch(`${COLAB_BASE}/runtimes`, { headers: colabHeaders(bearer, env) });
      return new Response(await resp.text(), {
        status: resp.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (pathname === "/api/colab/runtimes" && request.method === "POST") {
      const resp = await fetch(`${COLAB_BASE}/runtimes`, {
        method: "POST",
        headers: colabHeaders(bearer, env),
        body: await request.text(),
      });
      return new Response(await resp.text(), {
        status: resp.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const rtMatch = pathname.match(/^\/api\/colab\/runtimes\/([^/]+)$/);
    if (rtMatch) {
      const id = encodeURIComponent(decodeURIComponent(rtMatch[1]));
      const resp = await fetch(`${COLAB_BASE}/runtimes/${id}`, {
        method: request.method,
        headers: colabHeaders(bearer, env),
      });
      return new Response(await resp.text(), {
        status: resp.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    return json({ error: "Not found" }, 404);
  },
};

export default worker;
