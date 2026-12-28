import { Copy } from "@/components/language";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readApi } from "@/lib/server-api";
import { formatPrice, formatTime, formatDate } from "@/lib/search";
import { MemberAction } from "@/components/member-action";
import type { Admin } from "@/components/member-tools";
type Operations = {
  photos: { revision: string; image: string }[];
  pairs: {
    evidence: string;
    first_id: string;
    second_id: string;
    display_name: string;
    decision: string | null;
  }[];
  metrics: { gross: number; earned: number; confirmed: number };
  checks: { owner: string; state: string; expires: string }[];
  flags: { id: string; rider: string; boarding: string; departure: string }[];
  review: { id: string; amount: number; state: string }[];
  people: {
    id: string;
    display_name: string;
    kind: string | null;
    reports: number;
  }[];
  cases: {
    booking_id: string;
    reason: string;
    resolved: boolean;
    created: string;
  }[];
  events: { actor: string; subject: string; action: string; created: string }[];
};
export default async function AdminPage() {
  const user = await readApi<{ moderator: boolean }>("me/settings");
  if (!user.moderator) notFound();
  const [ops, admin, account] = await Promise.all([
    readApi<Operations>("admin/operations"),
    readApi<Admin>("admin"),
    readApi<{ demo: boolean }>("me"),
  ]);
  const box = "rounded-2xl border border-border bg-card p-5";
  const row =
    "mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 text-sm wrap-anywhere";
  return (
    <div className="mx-auto grid max-w-5xl gap-5 px-4 py-10">
      <Link href="/dashboard/passenger" className="underline">
        <Copy text={"Back to my trips"} />
      </Link>
      <h1 className="text-3xl font-extrabold">
        <Copy text={account.demo ? "Sandbox operations" : "Operations"} />
      </h1>
      <div className="grid gap-3 sm:grid-cols-3">
        {Object.entries({
          ...admin.counts,
          confirmed: ops.metrics.confirmed,
          "Confirmed fares": formatPrice(ops.metrics.gross),
          "Recorded commissions": formatPrice(ops.metrics.earned),
        }).map(([k, v]) => (
          <div key={k} className={box}>
            <p className="capitalize text-muted-foreground">
              <Copy text={k} />
            </p>
            <strong className="text-2xl">{v}</strong>
          </div>
        ))}
      </div>
      {ops.photos.length > 0 && (
        <section className={box}>
          <h2 className="font-bold">
            <Copy text={"Profile photos awaiting review"} />
          </h2>
          {ops.photos.map((p) => (
            <div key={p.revision} className={row}>
              <Image
                src={p.image}
                unoptimized
                width={128}
                height={128}
                alt="Photo awaiting review"
              />
              {["approve", "reject"].map((action) => (
                <MemberAction
                  key={action}
                  label={
                    action === "approve" ? "Approve photo" : "Reject and erase"
                  }
                  data={{ action, revision: p.revision }}
                  path="me/photo"
                  confirm="Confirm photo decision?"
                />
              ))}
            </div>
          ))}
        </section>
      )}
      <section className={box}>
        <h2 className="text-xl font-bold">
          <Copy text={"Open disputes ("} />
          {admin.reports.length})
        </h2>
        {admin.reports.map((r) => (
          <div key={r.id} className={row}>
            {r.booking_id} &middot; {r.reason}
            {r.escalated && (
              <strong>
                <Copy text={"Independent review required"} />
              </strong>
            )}
            {r.appeal && (
              <p>
                <Copy text={"Appeal against"} /> {r.decision} &middot;{" "}
                {r.appeal}
              </p>
            )}
            {[
              ...(r.boarding === "no_show"
                ? [
                    ["uphold", "Uphold missed pickup"],
                    ["correct", "Confirm passenger boarded"],
                  ]
                : [["resolve", "Resolve report"]]),
              ...(r.escalated ? [] : [["escalate", "Escalate"]]),
            ].map(([action, label]) => (
              <MemberAction
                key={action}
                path={"admin/" + action + "/" + r.id}
                data={{}}
                label={label}
                confirm={label + "?"}
              />
            ))}
          </div>
        ))}
      </section>
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Account matches ("} />
          {ops.pairs.length})
        </summary>
        <p>
          <Copy
            text={
              "Shared names, vehicle models and colours can be coincidental. Decisions here only track review."
            }
          />
        </p>
        {ops.pairs.map((p) => (
          <div key={p.first_id + p.second_id} className={row}>
            {p.display_name} &middot;{" "}
            <Copy text={p.evidence.replaceAll("_", " ")} /> &middot;{" "}
            {p.first_id.slice(-8)} <Copy text={"and"} /> {p.second_id.slice(-8)}
            {(p.decision
              ? [["clear", "Clear after independent review"]]
              : [
                  ["dismiss", "Dismiss match"],
                  ["escalate", "Request independent review"],
                ]
            ).map(([decision, label]) => (
              <MemberAction
                key={decision}
                label={label}
                path="admin/pairs"
                data={{ first: p.first_id, second: p.second_id, decision }}
                confirm={label + "?"}
              />
            ))}
          </div>
        ))}
      </details>
      <section className={box}>
        <h2 className="text-xl font-bold">
          <Copy text={"Payment review ("} />
          {ops.review.length})
        </h2>
        {ops.review.map((r) => (
          <p key={r.id} className={row}>
            {r.id} &middot; <Copy text={r.state} /> &middot;{" "}
            {formatPrice(r.amount)}
          </p>
        ))}
        {account.demo &&
          admin.pending.map((b) => (
            <div className={row} key={b.id}>
              {b.id}
              <MemberAction
                data={{}}
                path={"admin/settle/" + b.id}
                label={"Record payout " + formatPrice(b.amount)}
              />
            </div>
          ))}
      </section>
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Travel checks ("} />
          {ops.flags.length})
        </summary>
        <p className="mt-2 text-sm">
          <Copy
            text={
              "Overlaps compare the full routes. Check each passenger's stops before taking action."
            }
          />
        </p>
        {ops.flags.map((f) => (
          <p className={row} key={f.id}>
            <Copy
              text={
                f.boarding === "no_show"
                  ? "Missed pickup"
                  : "Possible schedule overlap"
              }
            />{" "}
            &middot; {formatDate(f.departure)} <Copy text={"at"} />{" "}
            {formatTime(f.departure)} <Copy text={"IST · Traveller"} />{" "}
            {f.rider.slice(-8)} <Copy text={"· Booking"} /> {f.id}
          </p>
        ))}
      </details>
      {ops.checks.length > 0 && (
        <section className={box}>
          <h2 className="text-xl font-bold">
            <Copy text={"Pending provider checks"} />
          </h2>
          {ops.checks.map((c) => (
            <p className={row} key={c.owner}>
              {c.owner.slice(-8)} &middot; <Copy text={c.state} />{" "}
              <Copy text={"· Expires"} /> {formatDate(c.expires)}{" "}
              <Copy text={"at"} /> {formatTime(c.expires)} IST
            </p>
          ))}
        </section>
      )}
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Account access"} />
        </summary>
        {ops.people.map((p) => (
          <div key={p.id} className={row}>
            <span>
              {p.display_name} &middot; {p.id.slice(-8)} &middot; {p.reports}{" "}
              <Copy text={"open reports"} />
            </span>
            {(p.kind ? ["restore"] : ["suspend", "ban"]).map((action) => (
              <MemberAction
                key={action}
                path="admin/access"
                label={
                  action === "suspend"
                    ? "Suspend 24h"
                    : action === "ban"
                      ? "Ban"
                      : "Restore access"
                }
                data={{ action, target: p.id }}
                confirm={
                  action === "restore"
                    ? "Restore access?"
                    : "Sign out this account and withdraw unbooked rides?"
                }
              />
            ))}
          </div>
        ))}
      </details>
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Dispute history"} />
        </summary>
        {ops.cases.map((c, i) => (
          <p key={i} className={row}>
            {formatDate(c.created)} &middot; {c.booking_id} &middot; {c.reason}{" "}
            &middot; <Copy text={c.resolved ? "Resolved" : "Open"} />
          </p>
        ))}
      </details>
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Recent activity"} />
        </summary>
        {ops.events.map((e, i) => (
          <p className={row} key={i}>
            {formatDate(e.created)} {formatTime(e.created)} IST &middot;{" "}
            {e.actor.slice(-8)} &middot; {e.action} &middot;{" "}
            {e.subject.slice(-8)}
          </p>
        ))}
      </details>
    </div>
  );
}
