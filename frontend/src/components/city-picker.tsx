"use client";
import { openDialog, closeDialog } from "./dialog-motion";
import { useEffect, useId, useRef, useState } from "react";
import { MapPin, Search, X, ChevronDown } from "lucide-react";
import type { CityOption } from "@/lib/api-types";
import { useLanguage } from "./language";

type Results = { items: CityOption[]; unavailable: boolean };
export function CityPicker({
  id,
  name,
  label,
  cities,
  value,
  defaultId,
  onPick,
  optional = false,
  placeholder,
  className = "",
  omit = [],
}: {
  id?: string;
  name: string;
  label: string;
  cities: CityOption[];
  value?: string;
  defaultId?: string;
  onPick?: (city: CityOption) => void;
  optional?: boolean;
  placeholder?: string;
  className?: string;
  omit?: string[];
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null);
  const uid = useId();
  const { translate } = useLanguage();
  const [own, setOwn] = useState<CityOption | undefined>(
    cities.find((c) => c.id === defaultId),
  );
  const selected =
    value === undefined ? own : cities.find((c) => c.id === value);
  const { term, setTerm, result, lookup, retryLookup } = useCityLookup();
  const heading = translate(label);
  const rows = (lookup ? (result?.items ?? []) : cities.filter((c) => c.active))
    .filter((c) => !omit.includes(c.id))
    .slice(0, 16);
  function pick(city?: CityOption) {
    setOwn(city);
    if (city) onPick?.(city);
    closeDialog(dialog.current);
  }
  return (
    <>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      <button
        id={id}
        className={
          "flex w-full min-w-0 items-center justify-between gap-2 text-left " +
          className
        }
        type="button"
        aria-label={heading}
        aria-haspopup="dialog"
        onClick={() => {
          openDialog(dialog.current);
          input.current?.focus();
        }}
      >
        <span className="truncate">
          {selected?.name ??
            placeholder ??
            translate(optional ? "Any city" : "Select city")}
        </span>
        <ChevronDown size={16} className="shrink-0" aria-hidden />
      </button>
      <dialog
        onCancel={(event) => {
          event.preventDefault();
          closeDialog(event.currentTarget);
        }}
        ref={dialog}
        aria-labelledby={uid}
        onClose={() => {
          setTerm("");
        }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,28rem)] rounded-3xl border border-border bg-card p-0 text-foreground shadow-xl backdrop:bg-black/45"
      >
        <div className="flex max-h-[84dvh] flex-col p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 id={uid} className="text-xl font-bold">
              {heading}
            </h2>
            <button
              type="button"
              className="rounded-full bg-muted p-2"
              aria-label={translate("Close")}
              onClick={() => closeDialog(dialog.current)}
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-border px-3 focus-within:ring-2 focus-within:ring-primary">
            <Search size={18} aria-hidden />
            <input
              ref={input}
              className="w-full bg-transparent py-3 text-base outline-none"
              type="search"
              autoComplete="off"
              maxLength={80}
              placeholder={translate("Search Indian cities")}
              aria-label={translate("Search Indian cities")}
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (rows.length === 1) pick(rows[0]);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  dialog.current
                    ?.querySelector<HTMLButtonElement>("[data-city]")
                    ?.focus();
                }
              }}
            />
          </div>
          <div className="mt-3 overflow-y-auto overscroll-contain">
            {optional && !lookup && (
              <button
                type="button"
                className="w-full p-3 text-left font-semibold"
                onClick={() => pick()}
              >
                {translate("Any city")}
              </button>
            )}
            <p role="status" className="py-2 text-sm text-muted-foreground">
              {!lookup
                ? translate(
                    rows.length
                      ? "Upcoming trips"
                      : "Type at least two letters",
                  )
                : !result
                  ? translate("Searching…")
                  : result.unavailable
                    ? translate(
                        "City search unavailable. Showing saved matches only.",
                      )
                    : !rows.length
                      ? translate("No Indian cities found.")
                      : ""}
            </p>
            {lookup && result?.unavailable && (
              <button
                type="button"
                className="mb-2 font-semibold underline"
                onClick={retryLookup}
              >
                {translate("Try again.")}
              </button>
            )}
            {rows.map((city) => (
              <button
                type="button"
                data-city={city.id}
                key={city.id}
                onClick={() => pick(city)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                  e.preventDefault();
                  const next =
                    e.key === "ArrowUp"
                      ? e.currentTarget.previousElementSibling
                      : e.currentTarget.nextElementSibling;
                  if (next instanceof HTMLButtonElement && next.dataset.city)
                    next.focus();
                  else if (e.key === "ArrowUp") input.current?.focus();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-muted focus-visible:bg-muted"
              >
                <MapPin
                  size={19}
                  className="shrink-0 text-primary-strong"
                  aria-hidden
                />
                <span>
                  <strong className="block">{city.name}</strong>
                  <span className="text-sm text-muted-foreground">
                    {[
                      city.district !== city.name ? city.district : null,
                      city.region,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <a
            className="mt-3 text-xs text-muted-foreground underline"
            href="https://open-meteo.com/en/docs/geocoding-api"
            target="_blank"
            rel="noreferrer"
          >
            Open-Meteo · GeoNames
          </a>
        </div>
      </dialog>
    </>
  );
}

export function useCityLookup() {
  const [term, update] = useState("");
  const [result, setResult] = useState<Results>();
  const [retry, again] = useState(0);

  const q = term.trim();
  const lookup = q.length >= 2;
  useEffect(() => {
    if (!lookup) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          "/api/v1/cities?q=" + encodeURIComponent(q),
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) throw Error();
        const data: Results = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted)
          setResult({ items: [], unavailable: true });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, lookup, retry]);

  return {
    term,
    lookup,
    result,
    setTerm: (value: string) => {
      if (value.trim() !== q) setResult(undefined);
      update(value);
    },
    retryLookup: () => {
      setResult(undefined);
      again((v) => v + 1);
    },
  };
}
