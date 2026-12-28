import { Copy } from "@/components/language";
import { readApi } from "@/lib/server-api";

import { AccountForm } from "@/components/account-form";

export async function AccountPage({ mode }: { mode: "login" | "register" }) {
  const { local, sandbox } = await readApi<{
    local: boolean;
    sandbox: boolean;
  }>("auth/otp/mode");
  const register = mode === "register";
  return (
    <div className="mx-auto max-w-[29rem] px-5 py-12 sm:py-20">
      <div className="hs-account">
        <section aria-labelledby="account-title" className="sm:px-3">
          <h1
            id="account-title"
            className="mb-7 text-3xl font-bold tracking-tight"
          >
            <Copy
              text={register ? "Create an account" : "Log in to HumSafar"}
            />
          </h1>
          <AccountForm mode={mode} demo={sandbox} local={local} />
        </section>
      </div>
    </div>
  );
}
