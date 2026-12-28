const { chromium } = require(process.env.HUMSAFAR_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const baseURL = "http://127.0.0.1:3001",
    browser = await chromium.launch({ channel: "chrome" });
  const btn = (p, name) =>
    p.getByRole("button", { name, exact: typeof name === "string" });
  async function open(name, path) {
    const p = await browser.newPage({
      baseURL,
      viewport: { width: 390, height: 850 },
    });
    p.setDefaultTimeout(12500);
    p.on("dialog", (d) => d.accept());
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
    });
    await p.context().addCookies([
      {
        url: baseURL,
        name: "humsafar_session",
        value: process.env[name],
        httpOnly: true,
      },
    ]);
    await p.goto(path);
    return p;
  }
  try {
    const legacy = await browser.newPage({baseURL,viewport:{width:390,height:850}});
    await legacy.goto("/login");
    await btn(legacy,"Recover an existing account").click();
    await btn(legacy,"Use a support code").click();
    await legacy.fill('[name="legacy_email"]',"legacy@example.test");
    await legacy.fill('[name="legacy_proof"]',process.env.HS_RECOVERY);
    await legacy.fill("#mobile","0004567890");
    await btn(legacy,"Send OTP").click();
    await legacy.fill("#otp",await legacy.locator("[data-test-otp]").innerText());
    await btn(legacy,"Recover account").click();
    await legacy.waitForURL("**/dashboard/passenger");
    await legacy.getByText("Hello, Returning Rider").waitFor();
    await legacy.close();
    console.log("Legacy support recovery and OTP passed");
    const d = await open("driver", "/dashboard/driver");
    await btn(d, "Start ride").click();
    await d.getByLabel("Passenger boarding code").fill("012345");
    await btn(d, "Confirm pickup").click();
    await btn(d, "Complete ride").click();
    await d
      .locator("article")
      .getByText(/Completed/)
      .waitFor();
    console.log("Driver start, six-digit boarding and completion passed");
    const p = await open("passenger", "/");
    const menu = btn(p, "Open navigation");
    await menu.focus();
    await p.keyboard.press("Enter");
    await p.locator("#mobile-navigation").waitFor();
    await p.keyboard.press("Tab");
    await p.keyboard.press("Escape");
    await menu.waitFor();
    assert.ok(await menu.evaluate((el) => el === document.activeElement));
    for (const language of ["hi", "mr"]) {
      await p.locator("#hs-locale").selectOption(language);
      await p.locator("form[lang=" + language + "]").waitFor();
      assert.equal(await btn(p, "Swap departure and destination").count(), 0);
      await p.goto("/offline.html");
      assert.equal(await p.locator("html").getAttribute("lang"), language);
      assert.notEqual(await p.locator("h1").innerText(), "HumSafar offline");
      await p.goto("/");
    }
    await p.locator("#hs-locale").selectOption("en");
    await p.locator("form[lang=en]").waitFor();
    console.log("Keyboard focus, translated search and offline labels passed");
    await btn(p,"Leaving from").click();
    const searchbox=p.locator("dialog[open]").getByRole("searchbox");
    await searchbox.fill("Chenn");
    await p.getByRole("button",{name:/Chennai.*Tamil Nadu/}).waitFor();
    await searchbox.press("Enter");
    assert.equal(await p.inputValue("[name=origin_city_id]"),"in-123456");
    await btn(p,"Swap departure and destination").click();
    assert.equal(await p.inputValue("[name=destination_city_id]"),"in-123456");
    await btn(p,"Going to").click();
    await searchbox.fill("no-such-city");
    await p.getByText("No Indian cities found.").waitFor();
    await searchbox.press("Escape");
    console.log("Provider city cache, keyboard selection, swap and empty results passed");
    await p.getByLabel("Theme").selectOption("dark");
    await p.reload();
    await p.waitForFunction(
      () => document.documentElement.dataset.theme === "dark",
    );
    await p.getByLabel("Theme").selectOption("system");
    for(const [field,city] of [["origin","delhi"],["destination","jaipur"]]){
      await p.locator('input[name="'+field+'_city_id"] + button').click();
      await p.locator("dialog[open]").getByRole("searchbox").fill(city);
      await p.locator('dialog[open] [data-city="'+city+'"]').click();
    }
    await btn(p, "Search rides").click();
    await btn(p, "Get route alerts").click();
    await p.getByText(/Route saved/).waitFor();
    await p.getByText("Nearby cities and recent searches").click();
    await btn(p, "Clear recent").click();
    await btn(p, "Clear recent").waitFor({ state: "detached" });
    await p.getByText("View ride").first().click();
    await p.getByText("City route preview").click();
    await p.route("https://router.project-osrm.org/**", (route) =>
      route.fulfill({
        json: {
          routes: [
            {
              geometry: "_p~iF~ps|U_ulLnnqC",
              distance: 148000,
              duration: 8100,
            },
          ],
        },
      }),
    );
    await p.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      }),
    );
    await btn(p, "Load road map").click();
    await p.getByText(/148.0 km/).waitFor();
    await btn(p, "Fit route").click();
    await btn(p, /2. Jaipur/).click();
    assert.match(
      await p
        .locator('a[href*="maps/search"]')
        .filter({ hasText: /Sindhi/ })
        .first()
        .getAttribute("href"),
      /Jaipur/,
    );
    await p.route(
      "**/api/v1/me/library",
      async (route) => {
        await new Promise((done) => setTimeout(done, 650));
        await route.continue();
      },
      { times: 1 },
    );
    await btn(p, "Save ride").click();
    await btn(p, /Saving/).waitFor();
    await btn(p, "Remove favourite").waitFor();
    await p.goto("/dashboard/passenger");
    await p.getByText(/Saved routes and rides .*2/).click();
    await btn(p, "Stop alerts").click();
    await btn(p, "Stop alerts").waitFor({ state: "detached" });
    await btn(p, "Remove").click();
    await p.getByText(/Saved routes and rides .*0/).waitFor();
    for (const language of ["hi", "mr"]) {
      await p.locator("#hs-locale").selectOption(language);
      await p.waitForFunction(
        (l) => document.documentElement.lang === l + "-IN",
        language,
      );
      assert.match(
        await p.locator("details:has(input[name=photo]) summary").innerText(),
        /[\u0900-\u097f]/,
      );
      assert.match(
        await p
          .locator("details:has(input[name=invitation]) summary")
          .innerText(),
        /[\u0900-\u097f]/,
      );
    }
    await p.locator("#hs-locale").selectOption("en");
    await p.getByText("Profile photo", { exact: true }).click();
    await p
      .locator("input[name=photo]")
      .setInputFiles(
        require("node:path").join(
          __dirname,
          "../frontend/public/icons/route-192.png",
        ),
      );
    await p.getByLabel(/I consent to photo/).check();
    await btn(p, "Submit photo").click();
    await p.getByText("Photo submitted for review.").waitFor();
    const photoReviewer = await open("reviewer", "/admin");
    await btn(photoReviewer, "Approve photo").click();
    await btn(photoReviewer, "Approve photo").waitFor({ state: "detached" });
    await photoReviewer.close();
    await p.reload();
    await p.getByText("Profile photo", { exact: true }).click();
    await btn(p, "Delete photo").click();
    await btn(p, "Delete photo").waitFor({ state: "detached" });
    await p.getByText("Emergency contacts", { exact: true }).click();
    await p.getByLabel(/I agree to share my display name/).check();
    await btn(p, "Create invitation").click();
    const code = await p.locator("form code").innerText();
    await d.getByText("Emergency contacts", { exact: true }).click();
    await d.getByLabel("Invitation code").fill(code);
    await d.getByLabel(/I agree to be a contact/).check();
    await btn(d, "Accept invitation").click();
    await btn(d, "Remove contact").click();
    await btn(d, "Remove contact").waitFor({ state: "detached" });
    console.log(
      "Road map fixture, photo review, deletion and mutual contacts passed",
    );
    await p.addInitScript(() => {
      Notification.requestPermission = async () => "granted";
      let current = null;
      PushManager.prototype.getSubscription = async () => current;
      PushManager.prototype.subscribe = async () =>
        (current = {
          endpoint: "https://fcm.googleapis.com/fcm/send/synthetic-test",
          unsubscribe: async () => {
            current = null;
            return true;
          },
        });
    });
    const changes = [];
    await p.route("**/api/v1/me/push", (route) => {
      const { action } = route.request().postDataJSON();
      changes.push(action);
      return route.fulfill({
        json: { key: "YQ", active: action === "subscribe" },
      });
    });
    await p.goto("/inbox");
    await btn(p, "Enable background alerts").click();
    await btn(p, "Disable background alerts").click();
    await btn(p, "Enable background alerts").waitFor();
    assert.deepEqual(changes.slice(-2), ["subscribe", "unsubscribe"]);
    console.log(
      "Localized safety panels and simulated push opt-in and opt-out passed",
    );
    console.log(
      "Theme persistence, recent searches, preview, favourites and route alerts passed",
    );
    await p.locator("summary").filter({ hasText: "Aarav" }).click();
    await p.getByLabel("Public review (optional)").fill("Trip review");
    await btn(p, "Submit rating").click();
    await btn(p, "Submit rating").waitFor({ state: "detached" });
    await p.getByText("Safety and support").click();
    await p.getByLabel("Issue or dispute").fill("Test dispute");
    await btn(p, "Submit report").click();
    await p.getByText("Report under review.").waitFor();
    const mod = await open("moderator", "/admin");
    assert.equal(await btn(mod, /Record payout/).count(), 0);
    await btn(mod, "Resolve report").click();
    await btn(mod, /Record payout/).waitFor();
    await p.getByLabel("Reason for review").fill("Synthetic appeal");
    await btn(p, "Appeal decision").click();
    await p.getByText("Report under review.").waitFor();
    await mod.reload();
    await mod.getByText("Independent review required").waitFor();
    assert.equal(await btn(mod, /Record payout/).count(), 0);
    await btn(mod, "Resolve report").click();
    await mod.getByText(/An independent moderator must review/).waitFor();
    const reviewer = await open("reviewer", "/admin");
    await reviewer.getByText(/Synthetic appeal/).waitFor();
    await btn(reviewer, "Resolve report").click();
    await btn(reviewer, /Record payout/).waitFor();
    await mod.reload();
    console.log(
      "Appeal reopened the payout hold and required independent review",
    );
    await btn(mod, /Record payout/).click();
    await btn(mod, /Record payout/).waitFor({ state: "detached" });
    await p.getByText("Report resolved.").waitFor();
    await d.reload();
    await d.getByText(/Sandbox payouts/).click();
    await d.getByText(/Recorded/).waitFor();
    console.log(
      "Inbox, rating, dispute hold, admin, resolution and driver earnings passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 450));
  process.exitCode = 1;
});
