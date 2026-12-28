"use client";

import { useState, useEffect, type ReactNode } from "react";
import { Plus, Minus } from "lucide-react";
import { Copy, useLanguage } from "./language";

export function PublishPanel({
  initial,
  children,
}: {
  initial: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(initial);
  useEffect(() => {
    const show = () => {
      if (location.hash === "#publish") setExpanded(true);
    };
    const activate = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (
        a?.pathname === location.pathname &&
        a.hash === "#publish" &&
        !e.metaKey &&
        !e.ctrlKey
      )
        setExpanded(true);
    };
    show();
    window.addEventListener("hashchange", show);
    document.addEventListener("click", activate);
    return () => {
      window.removeEventListener("hashchange", show);
      document.removeEventListener("click", activate);
    };
  }, []);
  return (
    <section
      id="publish"
      className="min-w-0 scroll-mt-5 rounded-xl border border-border bg-card"
    >
      <h2>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 rounded-xl p-5 text-left text-xl font-semibold hover:bg-muted"
          aria-expanded={expanded}
          aria-controls="publish-form"
          onClick={() => {
            if (expanded && location.hash === "#publish")
              history.replaceState(
                null,
                "",
                location.pathname + location.search,
              );
            setExpanded(!expanded);
          }}
        >
          <Copy text="Publish a ride" />
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-strong text-primary-foreground">
            {expanded ? (
              <Minus size={19} aria-hidden />
            ) : (
              <Plus size={19} aria-hidden />
            )}
          </span>
        </button>
      </h2>
      <div id="publish-form" hidden={!expanded} className="px-4 pb-5 sm:px-6">
        {children}
      </div>
    </section>
  );
}

export function TripList({
  items,
}: {
  items: { id: string; active: boolean; card: ReactNode }[];
}) {
  const { translate } = useLanguage();
  const [filter, setFilter] = useState("All");
  const active = items.filter((t) => t.active).length;
  const counts = {
    All: items.length,
    Active: active,
    History: items.length - active,
  };
  const current =
    (filter === "Active" && !active) ||
    (filter === "History" && active === items.length)
      ? "All"
      : filter;
  return (
    <>
      {items.length > 0 && (
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label={translate("Trip filters")}
        >
          {Object.entries(counts).map(([label, count]) => (
            <button
              key={label}
              type="button"
              aria-pressed={current === label}
              disabled={!count}
              onClick={() => setFilter(label)}
              className="min-h-11 rounded-full bg-muted px-3 text-sm sm:px-4 font-medium disabled:opacity-50 aria-pressed:bg-primary-strong aria-pressed:text-primary-foreground"
            >
              <Copy text={label} />{" "}
              <span className="ml-1 text-xs tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      )}
      {items.map(({ id, active, card }) => (
        <div
          key={id}
          hidden={current !== "All" && active !== (current === "Active")}
        >
          {card}
        </div>
      ))}
    </>
  );
}
