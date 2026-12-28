"use client";
import { Copy, useLanguage } from "@/components/language";

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { LocationSummary } from "@/lib/api-types";
import { formatDate, formatTime } from "@/lib/search";
import { post } from "@/lib/mutate";
import { Button } from "./ui/button";
import { MemberAction } from "./member-action";

type Contact = {
  id: string;
  name: string | null;
  mine: boolean;
  trips: {
    id: string | null;
    origin: LocationSummary;
    destination: LocationSummary;
  }[];
};
export type Safety = {
  photo: { image: string; state: string } | null;
  links: Contact[];
};
const box = "grid gap-3 rounded-2xl border border-border bg-card p-4 text-sm";
const field = "block w-full min-w-0 rounded-xl border border-border p-3";
async function pixels(file: File) {
  if (
    !file ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 4194304
  )
    throw Error("Choose a PNG, JPEG or WebP up to 4 MB.");
  const image = await createImageBitmap(file);
  try {
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context || !side) throw Error("Unable to resize image.");
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      128,
      128,
    );
    const rgba = context.getImageData(0, 0, 128, 128).data;
    let value = "";
    for (let i = 0; i < rgba.length; i += 4)
      value += String.fromCharCode(rgba[i], rgba[i + 1], rgba[i + 2]);
    return btoa(value);
  } finally {
    image.close();
  }
}
function useSafety() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [status, report] = useState("");
  function run(action: () => Promise<string>) {
    report("");
    start(async () => {
      try {
        report(await action());
        router.refresh();
      } catch (error) {
        report(error instanceof Error ? error.message : "Try again.");
      }
    });
  }
  return { busy, run, status };
}
export function SafetyPanel({ data, demo }: { data: Safety; demo: boolean }) {
  const { busy, run, status } = useSafety();
  const [code, setCode] = useState("");
  return (
    <section className="grid items-start gap-3 sm:grid-cols-2">
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Profile photo"} />
        </summary>
        {data.photo && (
          <div className="my-3 grid justify-items-start gap-2">
            {data.photo.image && (
              <Image
                unoptimized
                src={data.photo.image}
                alt="Your profile photo"
                width={96}
                height={96}
                className="rounded-full"
              />
            )}
            <p>
              <Copy text={data.photo.state} />
            </p>
            <MemberAction
              label="Delete photo"
              path="me/photo"
              data={{ action: "delete" }}
              confirm="Delete your photo?"
            />
          </div>
        )}
        <form
          className="mt-3 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const file = new FormData(form).get("photo") as File;
            run(async () => {
              await post("me/photo", {
                action: "upload",
                consent: true,
                pixels: await pixels(file),
              });
              form.reset();
              return "Photo submitted for review.";
            });
          }}
        >
          {demo && (
            <p>
              <Copy text={"Use a fictional image only."} />
            </p>
          )}
          <label>
            <Copy text={"Square crop, up to 4 MB"} />
            <input
              className={field}
              required
              type="file"
              name="photo"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
          <label>
            <input type="checkbox" required />{" "}
            <Copy
              text={
                "I consent to photo review and public display when my profile is visible."
              }
            />
          </label>
          <Button disabled={busy}>
            <Copy text={"Submit photo"} />
          </Button>
        </form>
      </details>
      <details className={box}>
        <summary className="cursor-pointer font-bold">
          <Copy text={"Emergency contacts"} />
        </summary>
        <p className="my-2">
          <Copy
            text={
              "Only people who accept your invitation can view trips you choose to share. No emergency alert is sent."
            }
          />
        </p>
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const result = await post<{ code: string }>("me/contact", {
                action: "invite",
                consent: true,
              });
              setCode(result.code);
              return "Code valid for 15 minutes.";
            });
          }}
        >
          <label>
            <input type="checkbox" required />{" "}
            <Copy
              text={
                "I agree to share my display name with the person who accepts."
              }
            />
          </label>
          <Button disabled={busy} variant="outline">
            <Copy text={"Create invitation"} />
          </Button>
          {code && <code className="select-all">{code}</code>}
        </form>
        <form
          className="my-4 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const token = new FormData(form).get("invitation");
            run(async () => {
              await post("me/contact", {
                action: "accept",
                code: token,
                consent: true,
              });
              form.reset();
              return "Contact accepted.";
            });
          }}
        >
          <label>
            <Copy text={"Invitation code"} />
            <input
              className={field}
              required
              pattern="[0-9a-f]{16}"
              name="invitation"
              autoComplete="off"
            />
          </label>
          <label>
            <input type="checkbox" required />{" "}
            <Copy text={"I agree to be a contact and share my display name."} />
          </label>
          <Button disabled={busy}>
            <Copy text={"Accept invitation"} />
          </Button>
        </form>
        {data.links.map((link) => (
          <article key={link.id} className="grid gap-2 border-t py-3">
            <strong>{link.name || <Copy text="Pending invitation" />}</strong>
            {link.name && (
              <p>
                <Copy
                  text={link.mine ? "Your contact" : "You are their contact"}
                />
              </p>
            )}
            {link.trips.map(({ origin: o, destination: d }, index) => (
              <p key={index}>
                {o.city.name} <Copy text={"to"} /> {d.city.name} ·{" "}
                {o.meeting_point} → {d.meeting_point} ·{" "}
                {formatDate(o.timestamp)} {formatTime(o.timestamp)} IST
              </p>
            ))}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post("me/contact", { action: "remove", link: link.id });
                  setCode("");
                  return "Access removed.";
                })
              }
            >
              <Copy text={link.name ? "Remove contact" : "Revoke invitation"} />
            </Button>
          </article>
        ))}
      </details>
      {status && (
        <p role="status" className="text-sm sm:col-span-2">
          <Copy text={status} />
        </p>
      )}
    </section>
  );
}
export function ContactShare({ links, id }: { links: Contact[]; id: string }) {
  const { busy, run, status } = useSafety();
  const { translate } = useLanguage();
  const choices = links.filter((l) => l.mine && l.name);
  if (!choices.length) return null;
  return (
    <details>
      <summary className="cursor-pointer font-semibold">
        <Copy text={"Share with emergency contacts"} />
      </summary>
      {choices.map((link) => {
        const shared = link.trips.some((t) => t.id === id);
        return (
          <Button
            className="mt-2"
            variant="outline"
            key={link.id}
            disabled={busy}
            onClick={() => {
              if (
                !shared &&
                !window.confirm(
                  translate(
                    "Share route, meeting points and schedule until arrival?",
                  ),
                )
              )
                return;
              run(async () => {
                await post("me/contact", {
                  action: shared ? "stop" : "share",
                  consent: true,
                  link: link.id,
                  booking: id,
                });
                return shared ? "Sharing stopped." : "Trip shared.";
              });
            }}
          >
            <Copy text={shared ? "Stop sharing with " : "Share with "} />
            {link.name}
          </Button>
        );
      })}
      {status && (
        <p role="status">
          <Copy text={status} />
        </p>
      )}
    </details>
  );
}
