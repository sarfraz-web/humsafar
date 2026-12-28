import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

export const demo = process.env.APP_ENVIRONMENT !== "production";

export async function backend(path: string, init: RequestInit = {}) {
  const origin = process.env.API_ORIGIN || "http://127.0.0.1:8000";
  const headers = new Headers(init.headers);
  const jar = await cookies();
  const names =
    path === "auth/challenge"
      ? ["humsafar_session", "humsafar_device"]
      : ["humsafar_session"];
  const tokens = names.flatMap((name) => {
    const token = jar.get(name)?.value;
    return token && /^[\w-]+$/.test(token) ? [name + "=" + token] : [];
  });
  if (tokens.length) headers.set("cookie", tokens.join("; "));
  return fetch(`${origin}/api/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
    redirect: "error",
    signal: init.signal ?? AbortSignal.timeout(12000),
  });
}

export async function readApi<T>(path: string, login = "/login"): Promise<T> {
  const response = await backend(path);
  if (response.status === 401) redirect(login);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error("Marketplace unavailable");
  return response.json();
}
