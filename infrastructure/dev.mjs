import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const origin = "http://127.0.0.1:8000";
async function probe(url) {
  try {
    const result = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return await result.json();
  } catch {
    return null;
  }
}
const npm = process.env.npm_execpath;
const next = "frontend/node_modules/next/dist/bin/next";
if (!existsSync(next)) {
  const result = spawnSync(
    process.execPath,
    [npm, "ci", "--no-fund", "--no-audit"],
    {
      cwd: "frontend",
      stdio: "inherit",
    },
  );
  if (result.status !== 0 || !existsSync(next)) {
    throw new Error(
      "Next.js installation failed. Check access to registry.npmjs.org.",
    );
  }
}

let api;
let web;
function cleanup() {
  web?.kill();
  api?.kill();
}
process.on("exit", cleanup);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => process.exit(0));
if (!(await probe(origin + "/api/v1/health/live"))) {
  const python =
    process.platform === "win32"
      ? ".venv/Scripts/python.exe"
      : ".venv/bin/python";
  if (!existsSync("backend/" + python)) {
    const result = spawnSync("uv", ["sync", "--locked"], {
      cwd: "backend",
      stdio: "inherit",
    });
    if (result.status !== 0)
      throw new Error("Install uv or create backend/.venv first.");
  }
  api = spawn(python, ["dev.py"], {
    cwd: "backend",
    stdio: "inherit",
  });
  for (let i = 0; i < 60 && api.exitCode === null; i++) {
    if ((await probe(origin + "/api/v1/health/ready"))?.checks?.sqlite) break;
    await wait(500);
  }
}
if (
  (await probe(origin + "/api/v1/health/live"))?.service !== "humsafar-api" ||
  !(await probe(origin + "/api/v1/health/ready"))?.checks?.sqlite
) {
  throw new Error("Expected the HumSafar SQLite development API on port 8000.");
}
const port = 3000;
if (
  (await probe("http://127.0.0.1:3000/api/health"))?.service === "humsafar-web"
) {
  console.log("HumSafar is already running at http://127.0.0.1:3000");
  if (!api) process.exit(0);
} else {
  web = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "dev",
      "--webpack",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      cwd: "frontend",
      stdio: "inherit",
      env: {
        ...process.env,
        API_ORIGIN: origin,
        APP_ENVIRONMENT: "development",
      },
    },
  );
  web.on("exit", (code) => process.exit(code ?? 0));

  // Compile the page and API entries before the first interactive session.
  // All warmup requests are anonymous GETs and stay on loopback.
  const local = "http://127.0.0.1:" + port;
  for (let i = 0; i < 60 && web.exitCode === null; i++) {
    if ((await probe(local + "/api/health"))?.service === "humsafar-web") {
      const listing = (await probe(origin + "/api/v1/rides"))?.items?.[0];
      const paths = [
        "/", "/login", "/register", "/search", "/dashboard/passenger",
        "/dashboard/driver", "/api/v1/me/events",
      ];
      if (/^[a-f0-9]{32}$/.test(listing?.id)) paths.push("/rides/" + listing.id);
      const warmed = await Promise.allSettled(paths.map(async (path) => {
        const response = await fetch(local + path, {
          redirect: "manual", signal: AbortSignal.timeout(20000),
        });
        await response.arrayBuffer();
        if (response.status >= 500) throw new Error("Page unavailable");
      }));
      if (warmed.some((r) => r.status === "rejected")) {
        console.warn("Some dev pages will compile on first use.");
      }
      console.log("HumSafar ready at " + local);
      break;
    }
    await wait(300);
  }
}
