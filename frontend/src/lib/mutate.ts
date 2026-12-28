export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const pending = new Set<Promise<unknown>>();
let signingOut = false;

export async function post<T = unknown>(
  path: string,
  data: unknown = {},
  key?: string,
): Promise<T> {
  if (signingOut) throw new ApiError("Sign out in progress.", 409);
  if (path === "auth/logout") {
    signingOut = true;
    try {
      await Promise.allSettled([...pending]);
      const result = await send<T>(path, data, key);
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("hs.itinerary");
          localStorage.removeItem("hs.recent");
          sessionStorage.removeItem("hs.alerts");
        } catch {}
      }
      return result;
    } finally {
      signingOut = false;
    }
  }
  const task = send<T>(path, data, key);
  pending.add(task);
  try {
    const result = await task;
    if (path.endsWith("/cancel") || path === "auth/otp/confirm") {
      try {
        localStorage.removeItem("hs.itinerary");
      } catch {}
    }
    return result;
  } finally {
    pending.delete(task);
  }
}

async function send<T = unknown>(
  path: string,
  data: unknown = {},
  key?: string,
): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(result?.detail || "Please try again.", response.status);
  }
  if (response.status !== 204 && (!result || typeof result !== "object"))
    throw new ApiError(
      "Could not confirm the result. Check your trips before retrying.",
      502,
    );
  return result;
}
