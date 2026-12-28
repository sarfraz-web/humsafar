const { chromium } = require(process.env.HUMSAFAR_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const reduced of [false, true]) {
      const p = await browser.newPage({
        baseURL: "http://127.0.0.1:3000",
        viewport: { width: reduced ? 1280 : 390, height: 844 },
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        window.events = [];
        for (const name of ["animationstart", "transitionrun"])
          document.addEventListener(name, (e) => {
            if (e.target.closest?.("main,header"))
              window.events.push(e.animationName || e.propertyName);
          });
      });
      await p.goto("/login?role=driver");
      await p.locator("html[lang=en-IN]").waitFor();
      await p.locator("#mobile").fill("0001234567");
      await p.waitForTimeout(550);
      const check = async () => {
        assert.doesNotMatch(await p.locator("body").innerText(), /\bdemo\b/i);
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      };
      await check();
      assert.equal(
        await p.evaluate(() => window.events.includes("hs-arrive")),
        !reduced,
      );
      if (!reduced) {
        const menu = p.getByRole("button", { name: "Open navigation" });
        await menu.click();
        await p.locator("#mobile-navigation").waitFor();
        await p.keyboard.press("Escape");
        await p.locator("#mobile-navigation").waitFor({ state: "hidden" });
        assert.ok(await menu.evaluate((e) => e === document.activeElement));
      }
      await p
        .getByRole("link", {
          name: /New to HumSafar|Create an account|Create account/,
        })
        .first()
        .click();
      await p.waitForURL("**/register*");
      await p.locator("#display-name").waitFor();
      await check();
      await p.goto("/");
      await p.locator("#home-title").waitFor();
      await check();
      const suggestions = p.locator(
        'section[aria-labelledby="suggestions-title"] a',
      );
      assert.deepEqual(
        await suggestions.evaluateAll((items) =>
          items.map((a) => a.getAttribute("href")),
        ),
        ["/search", "/dashboard/driver#publish", "/dashboard/passenger"],
      );
      await p.locator("#popular-routes").waitFor({ state: "attached" });
      const search = await p.locator(".hs-hero-search").boundingBox();
      const photo = await p
        .locator('section[aria-labelledby="home-title"] img')
        .boundingBox();
      if (reduced) assert.ok(search.x + search.width <= photo.x);
      else assert.ok(search.y + search.height <= photo.y);
      const from = await p
        .getByRole("button", { name: "Leaving from" })
        .boundingBox();
      const to = await p
        .getByRole("button", { name: "Going to" })
        .boundingBox();
      assert.ok(from.y + from.height < to.y);
      await p.getByRole("button", { name: "Leaving from" }).click();
      const dlg = p.getByRole("dialog");
      await dlg.waitFor();
      await p.waitForTimeout(330);
      assert.equal(
        await dlg.evaluate((el) => getComputedStyle(el).opacity),
        "1",
      );
      await p.keyboard.press("Escape");
      await p.getByRole("button", { name: "Going to" }).click();
      assert.equal(await p.locator("dialog[open]").count(), 1);
      assert.ok(
        await p
          .locator("dialog")
          .first()
          .evaluate((el) => el.inert),
      );
      assert.ok(
        await p
          .locator("dialog[open] input")
          .evaluate((el) => el === document.activeElement),
      );
      await p.keyboard.press("Escape");
      await p.locator("dialog").first().waitFor({ state: "hidden" });
      await check();
      assert.deepEqual(errors, []);
      console.log(
        reduced ? "Reduced motion desktop passed" : "Animated mobile passed",
      );
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
