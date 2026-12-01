// Called by the integration runner with its isolated transport fixtures active.
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
export async function checkoutJourney(api) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  const record = process.env.RECORD_CHECKOUT_FIXTURE === "1";
  if (record) await mkdir(".local/fixture", { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 840 },
    ...(record && {
      recordVideo: {
        dir: ".local/fixture",
        size: { width: 1280, height: 840 },
      },
    }),
  });
  try {
    if (record)
      await context.addInitScript(() => {
        if (window !== top) return;
        addEventListener("DOMContentLoaded", () => {
          const label = document.createElement("div");
          label.textContent =
            "Automated checkout test  /  simulated Razorpay response";
          Object.assign(label.style, {
            position: "fixed",
            bottom: "18px",
            left: "18px",
            padding: "11px 16px",
            borderRadius: "9px",
            background: "#162e43",
            color: "white",
            font: "600 15px system-ui",
            zIndex: "2147483646",
            pointerEvents: "none",
          });
          document.body.append(label);
        });
      });
    await context.route("http://localhost:3001/v1/**", async (route) => {
      const req = route.request();
      const r = await route.fetch({
        url: api + new URL(req.url()).pathname.slice(3),
        timeout: 20000,
      });
      await route.fulfill({ response: r });
    });
    await context.exposeBinding("fixturePayment", (_, order) => ({
      razorpay_payment_id: order.replace("order_", "pay_"),
      razorpay_signature: createHmac("sha256", "fixture-secret")
        .update(order + "|" + order.replace("order_", "pay_"))
        .digest("hex"),
    }));
    await context.route(
      "https://checkout.razorpay.com/v1/checkout.js",
      (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: "window.Razorpay=class {constructor(options){this.options=options;}async open(){this.options.handler(await window.fixturePayment(this.options.order_id));}};",
        }),
    );
    await context.addInitScript(() => {
      window.SpeechRecognition = class {
        start() {
          this.onresult({ results: [[{ transcript: "Show my bag" }]] });
          this.onend();
        }
        abort() {
          this.onend?.();
        }
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    await page.goto("http://localhost:5173");
    await page
      .getByRole("button", { name: "Add Studio One to bag", exact: true })
      .click();
    const widget = page.frameLocator(
      'iframe[title="Frequency shopping assistant"]',
    );
    await widget.getByRole("button", { name: "Increase Studio One" }).waitFor();
    await widget.getByRole("button", { name: "Chat", exact: true }).click();
    await widget.getByRole("button", { name: "Use voice input" }).click();
    assert.equal(
      await widget.getByRole("textbox", { name: "Message" }).inputValue(),
      "Show my bag",
    );
    await widget.getByRole("button", { name: /^Bag/ }).click();
    const popupEvent = context.waitForEvent("page");
    await widget
      .getByRole("button", { name: "Razorpay test checkout" })
      .click();
    const popup = await popupEvent;
    if (record) await popup.setViewportSize({ width: 1280, height: 840 });
    await popup.getByRole("button", { name: /Pay.*in Test Mode/ }).waitFor();
    if (record) await popup.waitForTimeout(5000);
    await popup.getByRole("button", { name: /Pay.*in Test Mode/ }).click();
    await popup
      .getByText("Test payment confirmed. Return to your shopping bag.")
      .waitFor();
    if (record) await popup.waitForTimeout(5000);
    const popupVideo = popup.video();
    await popup.close();
    if (record && popupVideo)
      await popupVideo.saveAs(".local/fixture/popup.webm");
    await widget
      .getByText("Test payment confirmed.", { exact: false })
      .waitFor();
    await widget.getByRole("heading", { name: "Your bag is empty" }).waitFor();
    if (record) {
      await page.waitForTimeout(6000);
      const video = page.video();
      await page.close();
      await video.saveAs(".local/fixture/parent.webm");
    }
    console.log(
      "PASS: browser speech transcript, iframe checkout popup, signed fixture payment and cleared bag.",
    );
  } finally {
    await browser.close();
  }
}
