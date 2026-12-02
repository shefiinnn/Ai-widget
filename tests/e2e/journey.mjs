import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const store = process.env.STORE_URL || "http://localhost:5173";
await mkdir(".local/screens", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 840 } });
page.setDefaultTimeout(35000);
const failures = [];
page.on("pageerror", (error) => failures.push(error.message));

try {
  await page.goto(store);
  await page.getByRole("heading", { name: "Studio One", level: 2 }).waitFor();
  await page.locator(".productCard").first().waitFor();
  assert.equal(await page.locator(".productCard").count(), 26);
  await page.getByRole("button", { name: "Next slide" }).click();
  await page
    .getByRole("heading", { name: "Open Loop", exact: true, level: 2 })
    .waitFor();
  await page.getByRole("link", { name: "Browse earbuds" }).click();
  assert.equal(await page.locator(".productCard").count(), 8);
  await page.getByRole("button", { name: "Previous slide" }).click();
  await page
    .getByRole("heading", { name: "Studio One", exact: true, level: 2 })
    .waitFor();
  assert.equal(
    await page.getByRole("link", { name: "System capacity" }).count(),
    0,
  );
  await page.screenshot({ path: ".local/screens/storefront.png" });
  await page.getByRole("link", { name: "Browse headphones" }).click();
  assert.equal(await page.locator(".productCard").count(), 10);
  await page
    .getByRole("button", { name: "View Studio One", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add to bag" })
    .click();
  const widget = page.frameLocator(
    'iframe[title="Frequency shopping assistant"]',
  );
  await widget.getByRole("button", { name: "Increase Studio One" }).click();
  await widget.getByText("₹5,598", { exact: true }).waitFor();
  if (process.env.TEST_CHECKOUT_MISSING === "1") {
    await widget.getByRole("button", { name: "Checkout", exact: true }).click();
    await widget
      .getByRole("alert")
      .filter({ hasText: "test credentials" })
      .waitFor();
  }
  await widget.getByRole("button", { name: "Chat", exact: true }).click();
  await widget.getByRole("button", { name: "Headphones under ₹3,000" }).click();
  await widget.getByRole("button", { name: "Read aloud" }).first().waitFor();
  await widget.locator(".answer .miniProduct").first().waitFor();
  await page.screenshot({ path: ".local/screens/widget.png" });
  await widget.getByRole("button", { name: "Catalogue", exact: true }).click();
  await widget
    .getByRole("button", { name: "View Field Column", exact: true })
    .waitFor();
  await widget
    .getByRole("button", { name: "View Pocket Air", exact: true })
    .click();
  await widget.getByText(/Lightweight wireless earbuds/).waitFor();
  await widget.getByRole("button", { name: "Close assistant" }).click();
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open shopping assistant" }).click();
  await widget.getByRole("button", { name: "Chat", exact: true }).waitFor();
  assert.equal((await page.locator("iframe").boundingBox()).width, 390);
  await widget
    .getByRole("button", { name: "Edit message", exact: true })
    .click();
  await widget
    .getByRole("textbox", { name: "Edit message text" })
    .fill("Tell me about the Studio One headphones");
  await widget.getByRole("button", { name: "Send edited message" }).click();
  await widget
    .getByText("Tell me about the Studio One headphones", { exact: true })
    .waitFor();
  await widget.getByRole("button", { name: "Read aloud" }).waitFor();
  await widget.getByRole("button", { name: "Delete exchange" }).click();
  await widget.getByRole("heading", { name: "Find your next pair" }).waitFor();
  await widget.getByRole("button", { name: "Headphones under ₹3,000" }).click();
  await widget.getByRole("button", { name: "Read aloud" }).first().waitFor();
  await widget.getByRole("button", { name: "Clear chat", exact: true }).click();
  await widget.getByText("Delete all messages?").waitFor();
  await widget.getByRole("button", { name: "Clear chat", exact: true }).click();
  await widget.getByRole("heading", { name: "Find your next pair" }).waitFor();
  await widget.getByRole("button", { name: /^Bag/ }).click();
  await widget.getByText("₹5,598", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Open shopping assistant" }).click();
  await widget.getByRole("heading", { name: "Find your next pair" }).waitFor();
  await widget
    .getByRole("button", { name: "Headphones under ₹3,000" })
    .waitFor({ timeout: 5000 });
  assert.deepEqual(failures, []);
  console.log(
    "PASS: storefront, responsive chat, edit, delete, clear, and bag preservation.",
  );
} finally {
  await browser.close();
}
