"use client";
import { Copy } from "@/components/language";

import { useCityLookup } from "./city-picker";
import { closest } from "@/lib/geo";
import { PublicRoads } from "./road-map";
import { useLanguage } from "./language";
import { useEffect, useState } from "react";
import type { CityOption, LocationSummary } from "@/lib/api-types";
import { formatTime } from "@/lib/search";
import { Button } from "./ui/button";

// Approximate city centres, never exact pickup coordinates.
const points: Record<string, [number, number]> = {
  pune: [18.52, 73.86],
  mumbai: [19.08, 72.88],
  delhi: [28.61, 77.21],
  jaipur: [26.91, 75.79],
  bengaluru: [12.97, 77.59],
  mysuru: [12.3, 76.64],
};
function recent() {
  try {
    const records: unknown = JSON.parse(
      localStorage.getItem("hs.recent") || "[]",
    );
    return Array.isArray(records)
      ? records
          .filter(
            (v): v is string =>
              typeof v === "string" && /^[a-z0-9-]+:[a-z0-9-]+$/.test(v),
          )
          .slice(0, 4)
      : [];
  } catch {
    return [];
  }
}
export function remember(a: string, b: string) {
  const item = a + ":" + b;
  try {
    localStorage.setItem(
      "hs.recent",
      JSON.stringify([item, ...recent().filter((x) => x !== item)].slice(0, 4)),
    );
  } catch {}
}
export function QuickSearch({
  cities,
  choose,
  onCity,
}: {
  cities: CityOption[];
  onCity: (c: CityOption) => void;
  choose: (a: string, b?: string) => void;
}) {
  const [nearby, setNearby] = useState<ReturnType<typeof closest>>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const { t } = useLanguage();
  const { term: text, setTerm: setText, lookup, result } = useCityLookup();
  const [target, setTarget] = useState("pickup");
  useEffect(() => {
    const frame = requestAnimationFrame(() => setHistory(recent()));
    return () => cancelAnimationFrame(frame);
  }, []);
  function locate() {
    if (!navigator.geolocation) {
      setMessage(t("Location unavailable. Choose a city."));
      return;
    }
    setMessage(t("Locating..."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const matches = closest(
          coords.latitude,
          coords.longitude,
          undefined,
          cities,
        ).filter((p) => cities.some((c) => c.id === p.id));
        setNearby(matches);
        const city = cities.find((c) => c.id === matches[0]?.id);
        if (!city) {
          setMessage(t("No supported city within 80 km."));
          return;
        }
        select({ ...city, meeting_point: matches[0].name });
      },
      () => setMessage(t("Location unavailable. Choose a city.")),
      { timeout: 8000, maximumAge: 0, enableHighAccuracy: true },
    );
  }
  function select(c: CityOption) {
    onCity(c);
    if (target === "pickup") choose(c.id);
    else choose("", c.id);
    setMessage(
      c.name +
        " / " +
        (c.meeting_point && c.meeting_point !== c.name
          ? c.meeting_point
          : c.region),
    );
    setText("");
  }
  return (
    <details className="px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold text-primary-strong">
        {t("Nearby cities and recent searches")}
      </summary>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          className="rounded-lg border border-border bg-card p-2"
          aria-label={t("Search for")}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        >
          <option value="pickup">{t("Pickup")}</option>
          <option value="drop">{t("Drop-off")}</option>
        </select>
        <input
          aria-label={t("City or landmark")}
          placeholder={t("City or landmark")}
          className="min-w-0 rounded-lg border border-border p-2 text-base"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="button" variant="outline" onClick={locate}>
          {t("Use my location")}
        </Button>
      </div>
      {nearby.length > 0 && (
        <ul className="grid gap-1">
          {nearby.map((p) => (
            <li key={p.id + p.name}>
              <button
                type="button"
                className="p-2 underline"
                onClick={() => {
                  const c = cities.find((c) => c.id === p.id);
                  if (c) select({ ...c, meeting_point: p.name });
                }}
              >
                {p.name} - {p.d.toFixed(1)} <Copy text={"km"} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {lookup && !result && (
        <p role="status">
          <Copy text="Searching…" />
        </p>
      )}
      {lookup && result?.unavailable && (
        <p role="status">
          <Copy text="City search unavailable. Showing saved matches only." />
        </p>
      )}
      {lookup && result && !result.unavailable && !result.items.length && (
        <p role="status">
          <Copy text="No Indian cities found." />
        </p>
      )}
      {lookup && result && (
        <ul className="max-h-60 overflow-auto">
          {result.items.map((c) => (
            <li key={c.id}>
              <button
                className="p-2 underline"
                type="button"
                onClick={() => select(c)}
              >
                {c.name} / {c.meeting_point || c.region}
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="status">
          <Copy text={message} />
        </p>
      )}
      {history.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {history.map((r) => {
            const [a, b] = r.split(":");
            return (
              <button
                key={r}
                type="button"
                className="rounded-xl bg-muted p-2 capitalize"
                onClick={() => choose(a, b)}
              >
                {cities.find((c) => c.id === a)?.name ?? a} <Copy text={"to"} />{" "}
                {cities.find((c) => c.id === b)?.name ?? b}
              </button>
            );
          })}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setHistory([]);
              localStorage.removeItem("hs.recent");
            }}
          >
            {t("Clear recent")}
          </button>
        </div>
      )}
    </details>
  );
}
export function Preview({ stops }: { stops: LocationSummary[] }) {
  const [selected, setSelected] = useState(0);
  const coords = stops.map(({ city }) =>
    city.latitude && city.longitude
      ? [city.latitude, city.longitude]
      : points[city.id],
  );
  if (coords.some((p) => !p)) return null;
  const xs = coords.map((p) => p[1]),
    ys = coords.map((p) => -p[0]);
  const scale = Math.min(
    246 / Math.max(0.1, Math.max(...xs) - Math.min(...xs)),
    116 / Math.max(0.1, Math.max(...ys) - Math.min(...ys)),
  );
  const pos = xs.map((x, i) => [
    150 + (x - (Math.min(...xs) + Math.max(...xs)) / 2) * scale,
    80 + (ys[i] - (Math.min(...ys) + Math.max(...ys)) / 2) * scale,
  ]);
  const stop = stops[selected];
  return (
    <details className="mt-4 rounded-xl bg-muted p-3">
      <summary className="cursor-pointer text-sm font-bold">
        <Copy text={"City route preview"} />
      </summary>
      <svg
        viewBox="0 0 300 160"
        className="mx-auto max-h-60 w-full"
        aria-hidden
      >
        <polyline
          fill="none"
          stroke="var(--primary-strong)"
          strokeWidth="3"
          strokeDasharray="6 4"
          points={pos.map((p) => p.join(",")).join(" ")}
        />
        {pos.map(([x, y], i) => (
          <g key={i}>
            <circle
              cx={x}
              cy={y}
              r={selected === i ? 14 : 10}
              fill="var(--primary-strong)"
            />
            <text
              x={x}
              y={y + 4}
              fontSize={12}
              textAnchor="middle"
              fill="var(--primary-foreground)"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-2">
        {stops.map((s, i) => (
          <button
            key={s.city.id}
            aria-pressed={i === selected}
            className="rounded-lg px-2 py-1 text-sm aria-pressed:bg-card aria-pressed:font-bold"
            onClick={() => setSelected(i)}
          >
            {i + 1}. {s.city.name}
          </button>
        ))}
      </div>
      <a
        target="_blank"
        rel="noreferrer"
        className="mt-2 block underline"
        href={
          "https://www.google.com/maps/search/?api=1&query=" +
          encodeURIComponent(
            stop.meeting_point + ", " + stop.city.name + ", India",
          )
        }
      >
        {stop.meeting_point} &middot; {formatTime(stop.timestamp)} IST
      </a>
      <PublicRoads stops={stops} />
      <small>
        <Copy
          text={"Approximate city centres. Open Maps for road directions."}
        />
      </small>
    </details>
  );
}
