"use client";
import { Copy, useLanguage } from "@/components/language";

import { useMemo, useState } from "react";
import type { LocationSummary } from "@/lib/api-types";
import { hubs, decodeRoute, type Point } from "@/lib/geo";
import { Button } from "./ui/button";

function project([lat, lon]: Point, z: number): Point {
  const scale = 256 * 2 ** z;
  return [
    (scale * (lon + 180)) / 360,
    (scale * (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI)) / 2,
  ];
}
export function RoadMap({
  line,
  tiles = false,
}: {
  line: Point[];
  tiles?: boolean;
}) {
  const { translate } = useLanguage();
  const [zoom, setZoom] = useState(0),
    [offset, move] = useState([0, 0]);
  const shape = useMemo(() => {
    const world = line.map((p) => project(p, 0));
    const x = world.map((p) => p[0]),
      y = world.map((p) => p[1]);
    const base = Math.max(
      1,
      Math.min(
        15,
        Math.floor(
          Math.log2(
            Math.min(
              325 / (Math.max(...x) - Math.min(...x)),
              205 / (Math.max(...y) - Math.min(...y)),
            ),
          ),
        ),
      ),
    );
    const z = Math.max(1, Math.min(17, base + zoom));
    const left =
      ((Math.min(...x) + Math.max(...x)) / 2) * 2 ** z - 180 + offset[0];
    const top =
      ((Math.min(...y) + Math.max(...y)) / 2) * 2 ** z - 120 + offset[1];
    const points = world.map(([a, b]) => [a * 2 ** z - left, b * 2 ** z - top]);
    const images = [];
    if (tiles)
      for (let a = Math.floor(left / 256); a <= (left + 360) / 256; a++)
        for (let b = Math.floor(top / 256); b <= (top + 240) / 256; b++) {
          if (a >= 0 && b >= 0 && a < 2 ** z && b < 2 ** z)
            images.push({
              x: a * 256 - left,
              y: b * 256 - top,
              url:
                "https://tile.openstreetmap.org/" +
                z +
                "/" +
                a +
                "/" +
                b +
                ".png",
            });
        }
    return { points, images, z };
  }, [line, zoom, offset, tiles]);
  if (line.length < 2) return null;
  return (
    <div className="my-3 grid gap-2">
      <svg
        viewBox="0 0 360 240"
        role="img"
        aria-label={translate("Driving route")}
        className="w-full rounded-xl bg-muted"
      >
        {shape.images.map((tile) => (
          <image
            key={tile.url}
            href={tile.url}
            x={tile.x}
            y={tile.y}
            width="256"
            height="256"
          />
        ))}
        <polyline
          points={shape.points.map((p) => p.join(",")).join(" ")}
          stroke="#067340"
          fill="none"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        {[shape.points[0], shape.points[shape.points.length - 1]].map(
          (p, i) => (
            <circle
              key={i}
              cx={p[0]}
              cy={p[1]}
              r={7}
              fill={i ? "#b23e17" : "#005333"}
              stroke="white"
              strokeWidth="2"
            />
          ),
        )}
      </svg>
      <div className="flex flex-wrap gap-1">
        {[
          ["Zoom out", "−", -1],
          ["Zoom in", "+", 1],
        ].map(([label, symbol, delta]) => (
          <Button
            key={label}
            type="button"
            size="icon"
            variant="outline"
            aria-label={translate(String(label))}
            disabled={delta === 1 ? shape.z === 17 : shape.z === 1}
            onClick={() => {
              setZoom(zoom + Number(delta));
              move([0, 0]);
            }}
          >
            {symbol}
          </Button>
        ))}
        {(["Left", "Up", "Down", "Right"] as const).map((name, i) => (
          <Button
            key={name}
            type="button"
            variant="outline"
            size="icon"
            aria-label={translate("Pan " + name)}
            onClick={() =>
              move([
                offset[0] + [-85, 0, 0, 85][i],
                offset[1] + [0, -70, 70, 0][i],
              ])
            }
          >
            {["←", "↑", "↓", "→"][i]}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            move([0, 0]);
            setZoom(0);
          }}
        >
          <Copy text={"Fit route"} />
        </Button>
      </div>
      {tiles ? (
        <a
          className="text-xs underline"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors · Routing by OSRM
        </a>
      ) : (
        <small>Google Maps</small>
      )}
    </div>
  );
}
type Route = { geometry: string; distance: number; duration: number };
export function PublicRoads({ stops }: { stops: LocationSummary[] }) {
  const [route, set] = useState<Route | null>(null),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const points = stops.map(
    (s) =>
      hubs[s.city.id]?.find((h) =>
        h[0].toLowerCase().startsWith(s.meeting_point.toLowerCase()),
      ) ||
      hubs[s.city.id]?.[0] ||
      (s.city.latitude && s.city.longitude
        ? ([s.city.name, s.city.latitude, s.city.longitude] as [
            string,
            number,
            number,
          ])
        : undefined),
  );

  async function fetchRoute() {
    wait(true);
    report("");
    try {
      const response = await fetch(
        "https://router.project-osrm.org/route/v1/driving/" +
          points.map((p) => p?.[2] + "," + p?.[1]).join(";") +
          "?overview=simplified&geometries=polyline",
        {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) throw Error();
      const r = (await response.json()).routes?.[0];
      if (
        !r ||
        typeof r.geometry !== "string" ||
        r.geometry.length > 60000 ||
        decodeRoute(r.geometry).length < 2 ||
        !(r.distance > 0 && r.duration > 0)
      )
        throw Error();
      set(r);
    } catch {
      report("Road map unavailable. Try again or open Google Maps.");
    } finally {
      wait(false);
    }
  }
  const line = useMemo(() => decodeRoute(route?.geometry || ""), [route]);
  if (points.some((p) => !p)) return null;
  return (
    <div className="mt-3 grid gap-2 text-sm">
      <p>
        <Copy
          text={
            "Road preview between public landmarks. Loads OSRM and OpenStreetMap."
          }
        />
      </p>
      <p>{points.map((p) => p?.[0]).join(" → ")}</p>
      {!route ? (
        <Button disabled={busy} variant="outline" onClick={fetchRoute}>
          <Copy text={busy ? "Loading map…" : "Load road map"} />
        </Button>
      ) : (
        <>
          <strong>
            {(route.distance / 1000).toFixed(1)} <Copy text={"km ·"} />{" "}
            {Math.round(route.duration / 60)} <Copy text={"min · ETA"} />{" "}
            {new Intl.DateTimeFormat("en-IN", {
              timeZone: "Asia/Kolkata",
              dateStyle: "medium",
              timeStyle: "short",
            }).format(
              Date.parse(stops[0].timestamp) + route.duration * 1000,
            )}{" "}
            IST
          </strong>
          <RoadMap line={line} tiles />
        </>
      )}
      {error && (
        <p role="alert">
          <Copy text={error} />
        </p>
      )}
    </div>
  );
}
