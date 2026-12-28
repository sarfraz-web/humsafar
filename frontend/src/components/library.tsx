import { Copy } from "@/components/language";
import Link from "next/link";
import { formatDate, formatTime, searchHref } from "@/lib/search";
import { MemberAction } from "./member-action";
export type Library = {
  referral: string | null;
  routes: {
    origin: string;
    destination: string;
    origin_name: string;
    destination_name: string;
  }[];
  rides: {
    id: string;
    origin: string;
    destination: string;
    departure: string;
    origin_name: string;
    destination_name: string;
  }[];
  sessions: { key: string; expires: string; current: boolean }[];
};
export function LibraryPanel({ library }: { library: Library }) {
  const box = "rounded-2xl border border-border bg-card p-4";
  const row =
    "mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm";
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Saved routes and rides ("} />
          {library.routes.length + library.rides.length})
        </summary>
        {!library.routes.length && !library.rides.length && (
          <Link className="block pt-3 underline" href="/search">
            <Copy text={"Find rides to save"} />
          </Link>
        )}
        {library.routes.map((r) => (
          <div className={row} key={r.origin + r.destination}>
            <Link
              className="capitalize underline"
              href={searchHref({
                origin_city_id: r.origin,
                destination_city_id: r.destination,
              })}
            >
              {r.origin_name} <Copy text={"to"} /> {r.destination_name}
            </Link>
            <MemberAction
              data={{
                action: "unwatch",
                origin: r.origin,
                destination: r.destination,
              }}
              label="Stop alerts"
            />
          </div>
        ))}
        {library.rides.map((r) => (
          <div className={row} key={r.id}>
            <Link className="capitalize underline" href={"/rides/" + r.id}>
              {r.origin_name} <Copy text={"to"} /> {r.destination_name} &middot;{" "}
              {formatDate(r.departure)}
            </Link>
            <MemberAction
              data={{ action: "remove", target: r.id }}
              label="Remove"
            />
          </div>
        ))}
      </details>
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Active sessions ("} />
          {library.sessions.length})
        </summary>
        {library.sessions.map((s) => (
          <div className={row} key={s.key}>
            <span>
              <Copy text={s.current ? "This device" : "Other session"} />{" "}
              <Copy text={"· expires"} /> {formatDate(s.expires)}{" "}
              <Copy text={"at"} /> {formatTime(s.expires)} IST
            </span>
            {!s.current && (
              <MemberAction
                data={{ action: "revoke", target: s.key }}
                label="Sign out session"
              />
            )}
          </div>
        ))}
      </details>
    </div>
  );
}
