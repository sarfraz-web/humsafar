"use client";
import { Copy } from "@/components/language";

import { useLanguage } from "./language";

import { post } from "@/lib/mutate";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useState,
  useRef,
  useEffect,
  type FormEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";

const inputStyles =
  "mt-1.5 h-11 w-full rounded-xl border border-transparent bg-muted px-3 text-base text-foreground placeholder:text-muted-foreground/80";

export function AccountForm({
  mode,
  demo,
  local,
}: {
  mode: "login" | "register";
  demo: boolean;
  local: boolean;
}) {
  const { translate: t } = useLanguage();
  const router = useRouter();
  const params = useSearchParams();
  const candidate = params.get("ride");
  const leg = params.get("leg");
  const segment = leg && /^[0-3]-[1-4]$/.test(leg) ? leg : null;
  const ride = candidate && /^[a-f0-9]{32}$/.test(candidate) ? candidate : null;
  const register = mode === "register";
  const [recover, setRecover] = useState(false);
  const [role, setRole] = useState<"passenger" | "driver">(
    params.get("role") === "driver" ? "driver" : "passenger",
  );

  return (
    <>
      <MobileForm
        key={recover ? "recover" : mode}
        local={local}
        mode={recover ? "recover" : mode}
        demo={demo}
        complete={() => {
          router.replace(
            ride
              ? "/rides/" + ride + (segment ? "?leg=" + segment : "")
              : role === "driver" && params.get("role") === "driver"
                ? "/dashboard/driver#publish"
                : `/dashboard/${role}`,
          );
          router.refresh();
        }}
      >
        {!ride && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">
              {t("Open dashboard")}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {(["passenger", "driver"] as const).map((value) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold capitalize has-checked:border-foreground has-checked:bg-muted"
                >
                  <input
                    type="radio"
                    name="dashboard"
                    value={value}
                    checked={role === value}
                    onChange={() => setRole(value)}
                    className="size-4 accent-primary"
                  />
                  {t(value)}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </MobileForm>
      {!register && (
        <button
          type="button"
          className="mt-3 min-h-11 w-full text-sm font-semibold text-primary-strong"
          onClick={() => setRecover(!recover)}
        >
          {t(recover ? "Back to login" : "Recover an existing account")}
        </button>
      )}
      <p className="mt-5 text-center text-sm text-muted-foreground">
        {register ? t("Already registered? ") : t("New to HumSafar? ")}
        <Link
          href={
            (register ? "/login" : "/register") +
            (ride
              ? "?ride=" + ride + (segment ? "&leg=" + segment : "")
              : role === "driver"
                ? "?role=driver"
                : "")
          }
          className="rounded-sm font-bold text-primary-strong hover:underline"
        >
          {register ? t("Log in") : t("Create an account")}
        </Link>
      </p>
    </>
  );
}

type Challenge = { ticket: string; test_code?: string; expires_in: number };

export function MobileForm({
  mode,
  demo,
  local,
  children,
  complete,
}: {
  mode: "register" | "login" | "link" | "recover";
  demo: boolean;
  local: boolean;
  children?: ReactNode;
  complete?: () => void;
}) {
  const { language, translate: t } = useLanguage();
  const router = useRouter();
  const register = mode === "register";
  const smsTest = demo && !local;
  const [phone, setPhone] = useState(smsTest ? "0001234567" : "");
  const [support, setSupport] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [challenge, setChallenge] = useState<Challenge>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [code, setCode] = useState("");
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  async function send() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const inputs = new FormData(form.current!);
      const response = await post<Challenge>("auth/otp/start", {
        phone,
        purpose: mode,
        ...(mode === "recover"
          ? {
              email: inputs.get("legacy_email"),
              proof: inputs.get("legacy_proof"),
              support,
            }
          : {}),
      });
      setChallenge(response);
      setCode("");
      setWait(30);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in unavailable.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!challenge) return send();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await post("auth/otp/confirm", {
        ticket: challenge.ticket,
        code,
        ...(register ? { display_name: data.get("display_name") } : {}),
        ...(register && !demo ? { invitation: data.get("invitation") } : {}),
      });
      if (complete) complete();
      else router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in unavailable.");
      setCode("");
      setBusy(false);
    }
  }
  return (
    <form
      ref={form}
      lang={language}
      method="post"
      onSubmit={submit}
      className="mt-5 grid gap-4"
    >
      {mode === "recover" && (
        <fieldset className="grid gap-3" hidden={!!challenge}>
          <legend className="mb-2 font-semibold">
            {t("Accounts without a linked mobile number")}
          </legend>
          {demo && (
            <p className="text-xs text-muted-foreground">
              {t("Use synthetic credentials only (@example.test).")}
            </p>
          )}
          <label className="text-sm font-semibold">
            {t("Account email")}
            <input
              className={inputStyles}
              name="legacy_email"
              type="email"
              autoComplete={demo ? "off" : "username"}
              maxLength={254}
              pattern={demo ? ".+@example[.](test|com)" : undefined}
              readOnly={busy || !!challenge}
              required
            />
          </label>
          <label className="text-sm font-semibold">
            {t(support ? "Support code" : "Previous password")}
            <input
              key={String(support)}
              name="legacy_proof"
              className={inputStyles}
              type="password"
              autoComplete={support || demo ? "off" : "current-password"}
              required
              maxLength={128}
              readOnly={busy || !!challenge}
            />
          </label>
          {support && (
            <p className="text-sm text-muted-foreground">
              {t("Contact support for a 15-minute code after identity review.")}
            </p>
          )}
          <button
            className="min-h-10 justify-self-start text-sm font-semibold text-primary-strong"
            type="button"
            disabled={busy}
            onClick={() => {
              setSupport(!support);
              setError("");
            }}
          >
            {t(support ? "Use previous password" : "Use a support code")}
          </button>
        </fieldset>
      )}
      {mode === "link" && (
        <p className="font-bold">
          <Copy text="Link a mobile number before signing out" />
        </p>
      )}
      {register && (
        <label className="text-sm font-semibold">
          {t("Display name")}
          <input
            id="display-name"
            name="display_name"
            className={inputStyles}
            autoComplete="off"
            required
            maxLength={60}
            pattern=".*\S.*"
            readOnly={!!challenge}
          />
        </label>
      )}
      {register && !demo && (
        <label>
          <Copy text="Beta invitation" />
          <input
            className={inputStyles}
            name="invitation"
            autoComplete="off"
            required
          />
        </label>
      )}
      {!challenge ? (
        <div>
          <label htmlFor="mobile" className="text-sm font-semibold">
            <Copy text="Mobile number" />
          </label>
          <div className="mt-1.5 flex items-center rounded-xl border border-transparent bg-muted focus-within:ring-2 focus-within:ring-ring">
            <span className="border-r border-border px-3 font-semibold">
              +91
            </span>
            <input
              type="tel"
              id="mobile"
              inputMode="numeric"
              autoComplete={demo ? "off" : "tel-national"}
              required
              pattern="[0-9]{10}"
              readOnly={smsTest}
              value={phone}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9]/g, "");
                setPhone(
                  (v.length === 12 && v.startsWith("91")
                    ? v.slice(2)
                    : v
                  ).slice(0, 10),
                );
              }}
              placeholder={demo ? "0001234567" : "98765 43210"}
              className="h-12 w-full min-w-0 bg-transparent px-3 text-base outline-none"
              disabled={busy}
            />
          </div>
          {demo && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t(
                smsTest
                  ? "Twilio will send an SMS to the configured test recipient."
                  : "Local sandbox: use 000 followed by seven digits. No real numbers.",
              )}
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-3" key={challenge.ticket}>
          <div className="flex items-center justify-between text-sm">
            <span>+91 ••••••{phone.slice(-4)}</span>
            <button
              type="button"
              disabled={busy}
              className="font-semibold text-primary-strong"
              onClick={() => {
                setChallenge(undefined);
                setError("");
                setCode("");
              }}
            >
              <Copy text="Change number" />
            </button>
          </div>
          <label className="text-sm font-semibold">
            <Copy text="Enter OTP" />
            <input
              id="otp"
              className={inputStyles + " text-center text-xl tracking-[.4em]"}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              autoFocus
              value={code}
              onChange={(e) =>
                setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))
              }
            />
          </label>
          <p role="status" className="text-sm text-muted-foreground">
            {challenge.test_code && demo ? (
              <>
                <Copy text="Local OTP" />{" "}
                <strong data-test-otp>{challenge.test_code}</strong>
              </>
            ) : (
              <Copy text="Check your SMS" />
            )}{" "}
            ·{" "}
            {challenge.expires_in === 300
              ? t("Valid for 5 minutes")
              : challenge.expires_in + "s"}
          </p>
          <button
            type="button"
            onClick={send}
            disabled={busy || wait > 0}
            className="justify-self-start text-sm font-semibold text-primary-strong disabled:text-muted-foreground"
          >
            <Copy text="Resend OTP" /> {wait > 0 && "(" + wait + "s)"}
          </button>
        </div>
      )}
      {children}
      {error && (
        <p role="alert" className="text-sm text-red-800">
          <Copy text={error} />
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? (
          t("Please wait.")
        ) : (
          <Copy
            text={
              !challenge
                ? "Send OTP"
                : register
                  ? "Verify and create account"
                  : mode === "link"
                    ? "Verify and link number"
                    : mode === "recover"
                      ? "Recover account"
                      : "Verify and log in"
            }
          />
        )}
      </Button>
    </form>
  );
}
