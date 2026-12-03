import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PROXY_TIMEOUT_MS = 55_000;

function resolveBackendOrigin(): string {
  const candidates = [
    process.env.BACKEND_API_URL,
    process.env.INTERNAL_API_URL,
    process.env.NEXT_PUBLIC_API_URL,
  ];
  for (const raw of candidates) {
    const cleaned = raw
      ?.trim()
      .replace(/^['"]+|['"]+$/g, "")
      .replace(/\/+$/, "");
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      return cleaned.replace(/(\/api\/v1)+$/i, "").replace(/\/+$/, "");
    }
  }
  if (process.env.HOSTNAME) {
    return "http://backend:8000";
  }
  if (process.env.VERCEL || process.env.NODE_ENV === "production") {
    return "https://parikshagrid-api.onrender.com";
  }
  return "http://localhost:8000";
}

async function handleProxy(req: NextRequest, { params }: { params: { path: string[] } }) {
  const subPath = Array.isArray(params.path) ? params.path.join("/") : "";
  const search = req.nextUrl.search || "";
  const backendOrigin = resolveBackendOrigin();
  const targetUrl = `${backendOrigin}/api/v1/${subPath}${search}`;

  const forwardHeaders = new Headers();
  req.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    // Exclude hop-by-hop, host, and content-length headers
    if (!["host", "connection", "transfer-encoding", "content-length"].includes(lowerKey)) {
      forwardHeaders.set(key, value);
    }
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  const init: RequestInit = {
    method: req.method,
    headers: forwardHeaders,
    redirect: "manual",
    signal: controller.signal,
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    try {
      const bodyBuffer = await req.arrayBuffer();
      if (bodyBuffer.byteLength > 0) {
        init.body = Buffer.from(bodyBuffer);
      }
    } catch {
      // Body empty or unreadable
    }
  }

  try {
    const res = await fetch(targetUrl, init);
    const resHeaders = new Headers();
    res.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (
        !["content-encoding", "transfer-encoding", "connection", "content-length"].includes(
          lowerKey
        )
      ) {
        resHeaders.set(key, value);
      }
    });

    const resBuffer = await res.arrayBuffer();
    return new NextResponse(Buffer.from(resBuffer), {
      status: res.status,
      statusText: res.statusText,
      headers: resHeaders,
    });
  } catch (err: any) {
    const isTimeout = err?.name === "AbortError";
    console.error(`[API Proxy] Error forwarding ${req.method} to ${targetUrl}:`, err);
    return NextResponse.json(
      {
        detail: isTimeout
          ? "Backend server is waking up or timed out. Please retry in a few seconds."
          : `Failed to proxy to backend: ${err?.message || "Upstream unreachable"}`,
      },
      { status: isTimeout ? 504 : 502 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
export const PATCH = handleProxy;
export const HEAD = handleProxy;
export const OPTIONS = handleProxy;
