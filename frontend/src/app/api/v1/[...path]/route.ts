import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BACKEND_INTERNAL_URL =
  process.env.INTERNAL_API_URL ||
  (process.env.HOSTNAME ? "http://backend:8000" : "http://localhost:8000");

async function handleProxy(req: NextRequest, { params }: { params: { path: string[] } }) {
  const subPath = Array.isArray(params.path) ? params.path.join("/") : "";
  const search = req.nextUrl.search || "";
  const targetUrl = `${BACKEND_INTERNAL_URL.replace(/\/+$/, "")}/api/v1/${subPath}${search}`;

  const forwardHeaders = new Headers();
  req.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    // Exclude hop-by-hop and host headers
    if (!["host", "connection", "transfer-encoding"].includes(lowerKey)) {
      forwardHeaders.set(key, value);
    }
  });

  const init: RequestInit = {
    method: req.method,
    headers: forwardHeaders,
    redirect: "manual",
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
      if (!["content-encoding", "transfer-encoding", "connection"].includes(lowerKey)) {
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
    console.error(`[API Proxy] Error forwarding ${req.method} to ${targetUrl}:`, err);
    return NextResponse.json(
      { detail: `Failed to proxy to backend: ${err.message}` },
      { status: 502 }
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
export const PATCH = handleProxy;
export const HEAD = handleProxy;
export const OPTIONS = handleProxy;
