import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError, post } from "../src/lib/mutate";

test("reservation sends only the seat count and retry key", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/v1/rides/abc/bookings");
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("idempotency-key"), "test-key");
    assert.equal(init.body, '{"seats":2}');
    return Response.json({ state: "held" }, { status: 201 });
  });
  assert.deepEqual(await post("rides/abc/bookings", { seats: 2 }, "test-key"), {
    state: "held",
  });
});

test("empty logout and rejected actions are handled", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async (): Promise<Response> => new Response(null, { status: 204 }),
  );
  assert.equal(await post("auth/logout"), null);
  mock.mock.mockImplementation(async () =>
    Response.json({ detail: "Sign in" }, { status: 401 }),
  );
  await assert.rejects(
    post("rides"),
    (error: unknown) =>
      error instanceof ApiError &&
      error.status === 401 &&
      error.message === "Sign in",
  );
});

test("logout waits for in-flight changes and prevents new writes", async (t) => {
  const calls: string[] = [];
  let done!: (r: Response) => void;
  const gate = new Promise<Response>((resolve) => {
    done = resolve;
  });
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url);
    return url.endsWith("logout") ? new Response(null, { status: 204 }) : gate;
  });
  const removal = post("me/vehicles/abc/remove");
  const logout = post("auth/logout");
  await assert.rejects(post("me/profile"), ApiError);
  assert.deepEqual(calls, ["/api/v1/me/vehicles/abc/remove"]);
  done(Response.json({ removed: true }));
  await Promise.all([removal, logout]);
  assert.equal(calls[1], "/api/v1/auth/logout");
});

test("an HTML response cannot count as a successful save", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("<html>Unavailable</html>"),
  );
  await assert.rejects(post("me/profile"), ApiError);
});
