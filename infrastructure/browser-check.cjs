const { chromium } = require(process.env.HUMSAFAR_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const baseURL = process.env.HUMSAFAR_TEST_ORIGIN || "http://127.0.0.1:3000";
  const approval = process.argv.includes("--approval");
  const driver = await browser.newPage({ baseURL }),
    passenger = await browser.newPage({
      baseURL,
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
  for (const p of [driver, passenger]) {
    p.setDefaultTimeout(30000);
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => console.log("error", e.message.slice(0, 300)));
    p.on("response", (r) => {
      if (r.status() >= 400 && r.status() !== 402)
        console.log(r.status(), new URL(r.url()).pathname);
    });
  }
  async function signup(p, name) {
    await p.goto("/register");
    await p.fill("#display-name", name);
    await p.fill(
      "#mobile",
      "000" + String(require("crypto").randomInt(10000000)).padStart(7, "0"),
    );
    await p.check("input[value=" + name + "]");
    await p.click("button[type=submit]");
    await p.fill("#otp", await p.locator("[data-test-otp]").innerText());
    await p.click("button[type=submit]");
    await p.waitForURL("**/dashboard/" + name);
  }
  async function layout(page, name) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(350);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " overflows",
    );
    if (
      process.env.HUMSAFAR_LAYOUT_PREVIEW &&
      process.env.HUMSAFAR_TEST_ORIGIN
    ) {
      await page.screenshot({
        path: require("node:path").join(
          require("node:os").tmpdir(),
          "hs-" + name + ".png",
        ),
      });
    }
  }
  const button = (p, name) =>
    p.getByRole("button", { name, exact: true }).click();
  try {
    await passenger.goto("/");
    await passenger.locator("#hs-locale").selectOption("hi");
    await passenger.locator("form[lang=hi]").waitFor();
    await passenger.locator("#hs-locale").selectOption("mr");
    await passenger.reload();
    await passenger.locator("form[lang=mr]").waitFor();
    await passenger.locator("#hs-locale").selectOption("en");
    await passenger.locator("form[lang=en]").waitFor();
    await passenger.getByText("Nearby cities and recent searches").click();
    await passenger
      .context()
      .grantPermissions(["geolocation"], { origin: baseURL });
    await passenger
      .context()
      .setGeolocation({ latitude: 18.52, longitude: 73.86 });
    await button(passenger, "Use my location");
    await passenger.waitForFunction(
      () => document.querySelector("[name=origin_city_id]").value === "pune",
    );
    await passenger
      .getByLabel("Search for", { exact: true })
      .selectOption("drop");
    await passenger
      .context()
      .setGeolocation({ latitude: 19.0546, longitude: 72.8402 });
    await button(passenger, "Use my location");
    await passenger
      .getByRole("button", { name: /Bandra station.*0[.]0/ })
      .waitFor();
    assert.equal(
      await passenger.inputValue("[name=destination_city_id]"),
      "mumbai",
    );
    await passenger
      .getByLabel("Search for", { exact: true })
      .selectOption("pickup");
    await passenger.getByLabel("City or landmark").fill("Silk");
    await passenger.getByRole("button", { name: /Bengaluru .*Silk/ }).click();
    assert.equal(
      await passenger.inputValue("[name=origin_city_id]"),
      "bengaluru",
    );
    console.log(
      "Language switch, simulated city location and landmark lookup passed",
    );
    await signup(driver, "driver");
    await driver.getByText("Profile and vehicles").click();
    await driver.fill("input[name=display_name]", "Example Driver");
    await button(driver, "Save profile");
    await driver.getByText("Hello, Example Driver").waitFor();
    await driver.getByText("Phone verified").waitFor();
    console.log("Mobile OTP registration passed");
    for (const [k, v] of Object.entries({
      model: "Swift",
      color: "Blue",
      luggage: "One bag",
    }))
      await driver.fill("details input[name=" + k + "]", v);
    await button(driver, "Save vehicle");
    await driver.getByText("Remove vehicle").waitFor();
    await button(driver, "Simulate driver verification");
    await driver
      .getByLabel("Saved vehicle", { exact: true })
      .selectOption({ index: 1 });
    await layout(driver, "publish");
    await button(driver, "Publish a ride");
    assert.ok(await driver.locator("#publish-form").isHidden());
    await button(driver, "Publish a ride");
    await button(driver, "Add stop");
    await button(driver, "Remove last stop");
    await button(driver, "Add stop");
    for (const [k, v] of Object.entries({
      origin: "mysuru",
      via0: "bengaluru",
      destination: "pune",
    })) {
      await driver.locator('input[name="' + k + '"] + button').click();
      await driver.locator("dialog[open]").getByRole("searchbox").fill(v);
      await driver.locator('dialog[open] [data-city="' + v + '"]').click();
    }
    await button(driver, "Use Suburban bus stand");
    assert.equal(
      await driver.inputValue("input[name=origin_point]"),
      "Suburban bus stand",
    );
    const date = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10);
    for (const [k, v] of Object.entries({
      origin_point: "Bus stand",
      via0_point: "Silk Board",
      destination_point: "Swargate",
      origin_time: date + "T07:30",
      via0_time: date + "T11:00",
      destination_time: date + "T23:00",
      seats: "3",
      price: "450.50",
    }))
      await driver.fill("#publish input[name=" + k + "]", v);
    if (approval) {
      await driver.getByText("Booking rules and preferences").click();
      await driver.check("[name=approval]");
    }
    await button(driver, "Publish ride");
    await driver.waitForURL("**/rides/*");
    await driver.getByText("Silk Board", { exact: true }).waitFor();
    console.log("profile, verification, vehicle and waypoints passed");
    const ride = driver.url();
    await driver.getByText("Manage ride").click();
    await driver.getByText("Trip inbox", { exact: false }).waitFor();
    await driver.getByText("No confirmed bookings yet.").count();
    await layout(driver, "driver");
    await driver.setViewportSize({ width: 360, height: 800 });
    await layout(driver, "driver-mobile");
    await driver.locator('nav.fixed a[href$="#publish"]').click();
    await driver.locator("#publish-form").waitFor();
    await layout(driver, "publish-mobile");
    await button(driver, "Publish a ride");
    await driver.setViewportSize({ width: 1280, height: 800 });
    await signup(passenger, "passenger");
    await passenger.getByText("No bookings yet.").waitFor();
    await layout(passenger, "empty");
    await passenger.locator('a[href="#account-tools"]').click();
    await passenger.waitForURL("**#account-tools");
    await passenger.locator(".hs-toolbar a[href='/inbox']").click();
    await passenger.waitForURL("**/inbox");
    await passenger.goto("/dashboard/passenger");
    await passenger.locator(".hs-toolbar a[href='/dashboard/driver']").click();
    await passenger.waitForURL("**/dashboard/driver");
    await passenger
      .locator(".hs-toolbar a[href='/dashboard/passenger']")
      .click();
    await passenger.waitForURL("**/dashboard/passenger");
    await passenger.goto(
      "/search?via_city_id=bengaluru&max_price=50000&departure_date=" + date,
    );
    await passenger
      .locator('a[href="' + new URL(ride).pathname + '"]')
      .first()
      .click();
    await button(passenger, "Copy ride link");
    await layout(passenger, "ride");
    await passenger.locator('a[href="#fare"]').click();
    await passenger.waitForURL("**#fare");
    const leg = passenger.locator(".hs-fare select");
    const full = await leg.inputValue();
    await leg.selectOption({ index: full === "0" ? 1 : 0 });
    assert.ok(new URL(passenger.url()).searchParams.has("leg"));
    await leg.selectOption(full);
    await passenger.setViewportSize({ width: 1280, height: 840 });
    await layout(passenger, "ride-wide");
    await passenger.setViewportSize({ width: 390, height: 844 });
    if (approval) {
      await button(passenger, "Seat 2");
      await button(passenger, "Seat 1");
      await passenger.getByLabel("Promo or referral code").fill("ride10");
      await passenger.getByRole("button", { name: /Request for/ }).click();
      await passenger.getByText(/Waiting for driver approval/).waitFor();
      assert.equal(
        await passenger
          .getByRole("button", { name: "Open sandbox checkout" })
          .count(),
        0,
      );
      await button(driver, "Accept");
      await passenger.getByText("Seat 2", { exact: true }).waitFor();
      await passenger.getByText(/Saved .*45\.05/).waitFor();
      console.log("Driver approval, chosen seat and discount passed");
    } else await passenger.getByRole("button", { name: /Reserve for/ }).click();
    const timer = passenger.getByRole("timer");
    await timer.waitFor();
    await passenger.getByRole("button", { name: /^Active / }).click();
    await timer.waitFor();
    await passenger.getByRole("button", { name: /^All / }).click();
    await layout(passenger, "held");
    const initial = await timer.innerText();
    await passenger.waitForTimeout(1250);
    assert.notEqual(await timer.innerText(), initial);
    await button(passenger, "Open sandbox checkout");
    await layout(passenger, "checkout");
    await button(passenger, "Close checkout");
    await button(passenger, "Open sandbox checkout");
    await button(passenger, "Simulate decline");
    await passenger.getByText(/Sandbox payment declined/).waitFor();
    await button(passenger, "Simulate success");
    await passenger
      .locator("article")
      .filter({ hasText: /confirmed ·/i })
      .first()
      .waitFor();
    await passenger
      .locator("summary")
      .filter({ hasText: "Trip inbox" })
      .click();
    await passenger
      .locator("summary")
      .filter({ hasText: "Example Driver" })
      .click();
    await driver.getByText(/Trip inbox.*[1-9] unread/).waitFor();
    await driver.getByText(/Trip inbox.*[1-9] unread/).click();
    await driver
      .locator("summary")
      .filter({ hasText: "passenger" })
      .click({ timeout: 10000 });
    await button(passenger, "Copy itinerary");
    const download = passenger.waitForEvent("download");
    await button(passenger, "Booking summary");
    assert.ok((await download).suggestedFilename().endsWith(".txt"));
    await passenger.fill("input[name=text]", "Meet at the bus stand");
    await button(passenger, "Send message");
    await passenger
      .getByText("Meet at the bus stand", { exact: true })
      .waitFor();
    assert.equal(
      await passenger.evaluate(() => document.body.scrollWidth <= innerWidth),
      true,
    );
    await driver
      .getByText("Meet at the bus stand", { exact: true })
      .waitFor({ timeout: 10000 });
    console.log("automatic reservation and chat events passed");
    await button(driver, "Mark all read");
    await driver.getByText(/0 unread/).waitFor();
    await passenger.getByText("Safety and support").click();
    await button(passenger, "Block traveller");
    await button(passenger, "Unblock traveller");
    await passenger.getByText("Send message").waitFor();
    console.log("mobile dark mode, filtered booking and two-party chat passed");
    if (approval) {
      await driver.getByText("Edit ride", { exact: true }).click();
      await driver.fill("input[name=pickup]", "City Museum");
      await button(driver, "Save changes");
      await driver
        .locator("article")
        .getByText("Ride updated.", { exact: true })
        .waitFor();
      await passenger.getByText("Boarding ticket", { exact: true }).click();
      await passenger.getByRole("img", { name: "Boarding code QR" }).waitFor();
      const invoice = passenger.waitForEvent("download");
      await button(passenger, "Download sandbox invoice");
      assert.match(
        (await invoice).suggestedFilename(),
        /^HumSafar-invoice-.*\.txt$/,
      );
      await passenger.getByText("Share, safety and offline access").click();
      await passenger.waitForFunction(
        () => navigator.serviceWorker?.controller,
      );
      await passenger.waitForFunction(() =>
        document.body.innerText.includes("City Museum"),
      );
      await button(passenger, "Save offline");
      await passenger.getByText(/Itinerary saved on this device/).waitFor();
      const saved = await passenger.evaluate(() =>
        localStorage.getItem("hs.itinerary"),
      );
      assert.ok(
        saved.includes("City Museum") && !/\d{6}/.test(JSON.parse(saved).text),
      );
      const cached = await passenger.evaluate(async () =>
        Promise.all(
          (await caches.keys()).map(async (key) =>
            (await (await caches.open(key)).keys()).map(
              (r) => new URL(r.url).pathname,
            ),
          ),
        ),
      );
      assert.deepEqual(cached.flat(), ["/offline.html"]);
      await passenger.context().setOffline(true);
      try {
        await passenger.goto("/dashboard/passenger?offline");
        await passenger
          .getByRole("heading", { name: "HumSafar offline" })
          .waitFor();
        assert.match(
          await passenger.locator("#trip").innerText(),
          /City Museum/,
        );
      } finally {
        await passenger.context().setOffline(false);
      }
      await passenger.goto("/dashboard/passenger");
      console.log(
        "Pickup edit, ticket, invoice, cache isolation and offline itinerary passed",
      );
    }
    await button(passenger, "Cancel booking");
    await passenger
      .getByRole("dialog")
      .getByText(/sandbox refund/)
      .waitFor();
    await button(passenger, "Keep booking");
    await button(passenger, "Cancel booking");
    await button(passenger, "Confirm cancellation");
    await passenger
      .getByText(/refunded ·/i)
      .first()
      .waitFor();
    assert.equal(
      await passenger.evaluate(() => localStorage.getItem("hs.itinerary")),
      null,
    );
    await button(driver, "Withdraw ride");
    await driver.keyboard.press("Escape");
    await button(driver, "Withdraw ride");
    await button(driver, "Confirm withdrawal");
    await driver
      .getByText(/Withdrawn/)
      .first()
      .waitFor();
    await driver.getByRole("button", { name: /^History / }).click();
    await driver
      .locator("article")
      .getByText(/Withdrawn/)
      .waitFor();
    await driver.getByRole("button", { name: /^All / }).click();
    console.log("cancellation, withdrawal and history passed");
    await driver.getByText("Profile and vehicles").click();
    const removed = driver.waitForResponse((r) => r.url().endsWith("/remove"));
    await button(driver, "Remove vehicle");
    await driver.getByText("Remove vehicle").waitFor({ state: "hidden" });
    await button(driver, "Log out");
    assert.equal((await removed).status(), 200);
    await driver.waitForURL(baseURL + "/");
    console.log("vehicle removal, logout passed");
  } catch (e) {
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 900));
  process.exitCode = 1;
});
