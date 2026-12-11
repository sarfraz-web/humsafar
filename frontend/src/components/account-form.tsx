"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DemoNotice } from "@/components/demo-notice";
import { Button } from "@/components/ui/button";

const inputStyles =
  "mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-base text-foreground placeholder:text-muted-foreground/80";

export function AccountForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const register = mode === "register";
  const [role, setRole] = useState<"passenger" | "driver">("passenger");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(`/dashboard/${role}`);
  }

  return (
    <>
      <DemoNotice>
        Demo account form. Use a sample email and password.
      </DemoNotice>
      <form method="post" onSubmit={submit} className="mt-6 grid gap-4">
        {register && (
          <div>
            <label htmlFor="display-name" className="text-sm font-semibold">
              Display name
            </label>
            <input
              id="display-name"
              type="text"
              autoComplete="off"
              placeholder="e.g. Demo Traveller"
              maxLength={60}
              className={inputStyles}
              required
            />
          </div>
        )}
        <div>
          <label htmlFor="email" className="text-sm font-semibold">
            Email address
          </label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="traveller@example.com"
            maxLength={254}
            className={inputStyles}
            required
          />
        </div>
        <div>
          <label htmlFor="password" className="text-sm font-semibold">
            Sample password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            minLength={8}
            maxLength={128}
            className={inputStyles}
            required
          />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">
            Dashboard preview
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(["passenger", "driver"] as const).map((value) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold capitalize has-checked:border-green-400 has-checked:bg-muted"
              >
                <input
                  type="radio"
                  name="dashboard"
                  value={value}
                  checked={role === value}
                  onChange={() => setRole(value)}
                  className="size-4 accent-primary"
                />
                {value}
              </label>
            ))}
          </div>
        </fieldset>
        <Button size="lg" type="submit" className="mt-1 w-full">
          {register ? "Preview registration" : "Continue to dashboard"}
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-foreground">
        {register ? "Already explored the demo? " : "New to ChalSaath? "}
        <Link
          href={register ? "/login" : "/register"}
          className="rounded-sm font-bold text-primary-strong hover:underline"
        >
          {register ? "Log in" : "Create an account"}
        </Link>
      </p>
    </>
  );
}
