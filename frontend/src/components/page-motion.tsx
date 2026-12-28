"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

export function PageMotion({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const path = usePathname();
  const animation = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = main.current;
    if (!el || !el.animate) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cancel = () => animation.current?.cancel();
    cancel();
    if (!reduce.matches)
      animation.current = el.animate(
        [
          { opacity: 0.35, translate: "0 8px" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 290, easing: "cubic-bezier(.18,.8,.26,1)" },
      );
    reduce.addEventListener("change", cancel);
    return () => {
      cancel();
      reduce.removeEventListener("change", cancel);
    };
  }, [path]);
  useEffect(() => {
    function leave(e: MouseEvent) {
      if (
        e.button !== 0 ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.shiftKey ||
        !(e.target instanceof Element)
      )
        return;
      const a = e.target.closest("a");
      const el = main.current;
      if (
        !a ||
        !el?.animate ||
        a.target ||
        a.hasAttribute("download") ||
        a.origin !== location.origin ||
        a.pathname === location.pathname ||
        matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      animation.current?.cancel();
      // Restore the current view if navigation stalls or is cancelled.
      animation.current = el.animate(
        [{ opacity: 1 }, { opacity: 0.45, offset: 0.22 }, { opacity: 1 }],
        { duration: 650, easing: "ease-out" },
      );
    }
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, []);
  return (
    <main ref={main} id="main-content" tabIndex={-1} className="grow">
      {children}
    </main>
  );
}
