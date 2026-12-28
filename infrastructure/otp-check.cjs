const { chromium } = require(process.env.HUMSAFAR_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      baseURL: "http://127.0.0.1:3000",
      viewport: { width: 390, height: 850 },
    });
    const phone =
      "000" +
      String(require("node:crypto").randomInt(10000000)).padStart(7, "0");
    for (const mode of ["register", "login"]) {
      await p.goto("/" + mode + "?role=driver");
      assert.equal(
        await p.locator("input[type=email],input[type=password]").count(),
        0,
      );
      if (mode === "register") await p.fill("#display-name", "OTP Rider");
      await p.fill("#mobile", phone);
      await p.getByRole("button", { name: "Send OTP", exact: true }).click();
      const code = await p.locator("[data-test-otp]").innerText();
      assert.match(code, /^[0-9]{6}$/);
      assert.ok(
        await p.getByRole("button", { name: /Resend OTP/ }).isDisabled(),
      );
      if (mode === "login") {
        await p.fill("#otp", code === "123456" ? "111111" : "123456");
        await p.click("button[type=submit]");
        await p.getByText("Invalid or expired OTP.").waitFor();
      }
      await p.fill("#otp", code);
      await p.click("button[type=submit]");
      await p.waitForURL("**/dashboard/driver#publish");
      await p.getByText("Hello, OTP Rider").waitFor();
      await p.getByRole("button", { name: "Log out" }).click();
      await p.waitForURL("http://127.0.0.1:3000/");
      console.log(mode, "OTP, driver redirect and logout passed");
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 400));
  process.exitCode = 1;
});
