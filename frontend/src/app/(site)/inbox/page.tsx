import { Copy } from "@/components/language";
import {
  BackgroundAlerts,
  AlertSettings,
  TripAlerts,
} from "@/components/alerts";
import Link from "next/link";
import { readApi } from "@/lib/server-api";
import { Conversation, type Inbox } from "@/components/member-tools";
import { Action, RefreshTrips } from "@/components/trip-actions";
import { formatDate, formatTime } from "@/lib/search";

export default async function Messages() {
  const inbox = await readApi<Inbox>("me/inbox");
  return (
    <div className="mx-auto grid max-w-5xl gap-5 px-5 py-10">
      <TripAlerts unread={inbox.unread} />
      <BackgroundAlerts />
      <AlertSettings />
      <RefreshTrips revision={inbox.revision} />
      <Link href="/dashboard/passenger" className="underline">
        <Copy text={"My trips"} />
      </Link>
      <h1 className="text-3xl font-bold">
        <Copy text={"Messages and alerts"} />
      </h1>
      <div className="grid items-start gap-5 md:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-xl font-bold">
            <Copy text={"Conversations"} />
          </h2>
          {!inbox.threads.length && (
            <p className="mt-3">
              <Copy text={"Trip chats open when your booking is confirmed."} />
            </p>
          )}
          {inbox.threads.map((t) => (
            <Conversation key={t.id} trip={t} />
          ))}
        </section>
        <section className="grid gap-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-xl font-bold">
            <Copy text={"Alerts ("} />
            {inbox.unread} <Copy text={"unread)"} />
          </h2>
          {inbox.unread > 0 && <Action label="Mark all read" path="me/read" />}
          {!inbox.notices.length && (
            <p>
              <Copy text={"You have no alerts."} />
            </p>
          )}
          {inbox.notices.map((n, i) => (
            <div key={i} className="border-t border-border pt-3 text-sm">
              <p className={n.seen ? "" : "font-semibold"}>
                <Copy text={n.body} />
              </p>
              <small>
                {formatDate(n.created)} &middot; {formatTime(n.created)} IST
              </small>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
