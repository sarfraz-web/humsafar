import { Info } from "lucide-react";

export function DemoNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2.5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm leading-relaxed text-green-950">
      <Info
        className="mt-0.5 size-4 shrink-0 text-primary-strong"
        aria-hidden="true"
      />{" "}
      {children}
    </p>
  );
}
