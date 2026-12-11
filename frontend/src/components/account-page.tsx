import { Route } from "lucide-react";
import { AccountForm } from "@/components/account-form";

export function AccountPage({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  return (
    <div className="mx-auto max-w-5xl px-4 py-9 sm:px-8 sm:py-14">
      <div className="grid overflow-hidden rounded-[1.75rem] border border-border bg-white md:grid-cols-[.8fr_1fr]">
        <div className="flex flex-col justify-end gap-4 bg-foreground px-6 py-8 text-white sm:px-9 md:p-9">
          <Route className="size-9 text-green-300" aria-hidden="true" />
          <p className="font-display text-3xl leading-tight font-extrabold tracking-[-0.055em] lg:text-4xl">
            Safar bhi,
            <br />
            saath bhi.
          </p>
          <p className="max-w-xs leading-relaxed text-green-50/85">
            Find a seat or share one on intercity trips across India.
          </p>
        </div>
        <section aria-labelledby="account-title" className="p-5 sm:p-9">
          <h1
            id="account-title"
            className="mb-5 text-3xl font-extrabold tracking-[-0.05em] sm:text-4xl"
          >
            {register ? "Create an account" : "Log in to ChalSaath"}
          </h1>
          <AccountForm mode={mode} />
        </section>
      </div>
    </div>
  );
}
