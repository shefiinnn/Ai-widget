// Called by the integration runner with its isolated transport fixtures active.
import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
export async function checkoutJourney(api) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  const context = await browser.newContext();
  try {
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
    await popup.getByRole("button", { name: /Pay.*in Test Mode/ }).click();
    await popup
      .getByText("Test payment confirmed. Return to your shopping bag.")
      .waitFor();
    await popup.close();
    await widget
      .getByText("Test payment confirmed.", { exact: false })
      .waitFor();
    await widget.getByRole("heading", { name: "Your bag is empty" }).waitFor();
    console.log(
      "PASS: browser speech transcript, iframe checkout popup, signed fixture payment and cleared bag.",
    );
  } finally {
    await browser.close();
  }
}
