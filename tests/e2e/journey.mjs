import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
const record = process.env.RECORD_DEMO === "1";
await mkdir(".local/screens", { recursive: true });
if (record) await mkdir("docs/demo", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 840 },
  ...(record && {
    recordVideo: { dir: ".local/screens", size: { width: 1280, height: 840 } },
  }),
});
const started = performance.now();
const cues = [];
const page = await context.newPage();
page.setDefaultTimeout(35000);
const failures = [];
page.on("pageerror", (e) => failures.push(e.message));
const beat = async (ms = 2000) => {
  if (record) await page.waitForTimeout(ms);
};
async function caption(text) {
  if (!record) return;
  cues.push({ at: (performance.now() - started) / 1000, text });
  await page.evaluate((text) => {
    let el = document.getElementById("demo-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "demo-caption";
      Object.assign(el.style, {
        pointerEvents: "none",
        position: "fixed",
        bottom: "18px",
        left: "24px",
        maxWidth: "58%",
        padding: "12px 17px",
        borderRadius: "10px",
        background: "#162e43",
        color: "white",
        font: "500 16px system-ui",
        zIndex: "9999",
      });
      document.body.append(el);
    }
    el.textContent = text;
  }, text);
  await beat(2100 + text.split(/\s+/).length * 400);
}
try {
  await page.goto(process.env.STORE_URL || "http://localhost:5173");
  await page.getByRole("heading", { name: "Find your frequency." }).waitFor();
  await page.locator(".productCard").first().waitFor();
  await page.screenshot({ path: ".local/screens/storefront.png" });
  await caption(
    "Frequency pairs a React audio storefront with an embeddable shopping assistant. The design target is one million shopper messages per day.",
  );
  await page.getByRole("button", { name: "Shop the collection" }).click();
  await page.getByRole("button", { name: "Headphones", exact: true }).click();
  assert.equal(await page.locator(".productCard").count(), 3);
  await page
    .getByRole("button", { name: "View Studio One", exact: true })
    .click();
  await page.getByRole("dialog").waitFor();
  await caption(
    "The storefront and embedded catalogue read the same products from PostgreSQL.",
  );
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  const widget = page.frameLocator(
    'iframe[title="Frequency shopping assistant"]',
  );
  await widget
    .getByRole("heading", { name: "Your bag", exact: true })
    .waitFor();
  await widget.getByRole("button", { name: "Increase Studio One" }).click();
  await widget.getByText("₹5,598", { exact: true }).waitFor();
  await caption(
    "Cart changes are saved through NestJS. Prices and totals are calculated on the server.",
  );
  await widget.getByRole("button", { name: "Chat", exact: true }).click();
  await widget.getByRole("button", { name: "Headphones under ₹3,000" }).click();
  await widget.getByRole("button", { name: "Read aloud" }).first().waitFor();
  await widget.locator(".answer .miniProduct").first().waitFor();
  await caption(
    "This recording uses catalogue fallback. A free OpenRouter key enables live AI tool calls.",
  );
  await page.screenshot({ path: ".local/screens/widget.png" });
  await widget
    .getByRole("textbox", { name: "Message" })
    .fill("Add Pocket Air to my bag");
  await widget.getByRole("button", { name: "Send message" }).click();
  await widget
    .getByText("Bag updated. Total ₹7497.", { exact: true })
    .waitFor();
  await caption(
    "Exact product commands still update the real bag when live AI is unavailable. The same cart services power both interfaces.",
  );
  await widget.getByRole("button", { name: "Catalogue", exact: true }).click();
  await widget
    .getByRole("button", { name: "View Pocket Air", exact: true })
    .click();
  await widget.getByText(/Lightweight wireless earbuds/).waitFor();
  await widget.getByRole("button", { name: "Back", exact: true }).click();
  await widget.getByRole("button", { name: /^Bag/ }).click();
  if (process.env.TEST_CHECKOUT_MISSING === "1") {
    await widget
      .getByRole("button", { name: "Razorpay test checkout" })
      .click();
    await widget
      .getByRole("alert")
      .filter({ hasText: "test credentials" })
      .waitFor();
  }
  await caption(
    "Razorpay checkout is restricted to Test Mode. This recording has no payment credentials.",
  );
  await widget.getByRole("button", { name: "Close assistant" }).click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "System capacity" })
    .click();
  await page.getByRole("heading", { name: /One million/ }).waitFor();
  await caption(
    "Capacity target: one million unique inbound shopper messages per day.",
  );
  await page.locator(".trafficModel").scrollIntoViewIfNeeded();
  await page.locator("#duration").fill("15");
  await caption(
    "The high-volume test exercises the real message route and database with a delayed local provider.",
  );
  await beat(2500);
  if (record) {
    await page.locator(".benchmark").scrollIntoViewIfNeeded();
    await caption(
      "The recorded load result lists completed turns, latency, errors and dropped arrivals. Free AI quotas are reported separately.",
    );
  }
  await page.screenshot({ path: ".local/screens/capacity.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://localhost:5173/");
  await page.getByRole("button", { name: "Open shopping assistant" }).click();
  await widget.getByRole("button", { name: "Chat", exact: true }).waitFor();
  const dims = await page.locator("iframe").boundingBox();
  assert.equal(dims.width, 390);
  await page.screenshot({ path: ".local/screens/mobile.png" });
  await beat(2500);
  assert.deepEqual(failures, []);
  console.log(
    "PASS: catalogue filter, product details, cross-origin add, cart quantity, chat, history, capacity and mobile embed.",
  );
} finally {
  const video = page.video();
  await context.close();
  if (record && video) {
    await copyFile(await video.path(), ".local/demo-source.webm");
    await writeFile(".local/cues.json", JSON.stringify(cues));
  }
  await browser.close();
}
