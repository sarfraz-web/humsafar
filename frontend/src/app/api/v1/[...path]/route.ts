import { backend } from "@/lib/server-api";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const path = (await params).path.join("/");
  if (
    !/^(auth\/(otp\/(start|confirm)|logout)|me\/(contact|photo|push|library|verifications|profile|vehicles|read|vehicles\/[a-f0-9]{32}\/remove)|admin\/(access|pairs)|admin\/(settle|resolve|escalate|correct|uphold)\/[a-f0-9]{32}|rides|rides\/[a-f0-9]{32}\/(bookings|cancel|estimate|journey|edit)|bookings\/[a-f0-9]{32}\/(payment-order|payment-result|payment-status|cancel|interact))$/.test(
      path,
    )
  ) {
    return new Response(null, { status: 404 });
  }
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("content-type") !== "application/json") {
    return new Response(null, { status: 403 });
  }
  const headers = new Headers({ origin, "content-type": "application/json" });
  const key = request.headers.get("idempotency-key");
  if (key) headers.set("idempotency-key", key);
  try {
    const body = await request.text();
    if (body.length > (path === "me/photo" ? 66000 : 8192))
      return new Response(null, { status: 413 });
    const upstream = await backend(path, { method: "POST", body, headers });
    const outgoing = new Headers({
      "cache-control": "no-store",
      "content-type": "application/json",
    });
    for (const cookie of upstream.headers.getSetCookie()) {
      outgoing.append("set-cookie", cookie);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: outgoing,
    });
  } catch {
    return Response.json(
      { detail: "Service unavailable. Please retry." },
      { status: 503 },
    );
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const name = (await params).path.join("/");
  if (name === "cities") {
    const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (q.length < 2 || q.length > 80)
      return new Response(null, { status: 400 });
    try {
      const result = await backend("cities?q=" + encodeURIComponent(q));
      return new Response(result.body, {
        status: result.status,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
        },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  if (name !== "me/events") return new Response(null, { status: 404 });
  try {
    const result = await backend("me/events", {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(70000)]),
    });
    if (!result.ok) return new Response(null, { status: result.status });
    return new Response(result.body, {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "no-store",
        "x-accel-buffering": "no",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
