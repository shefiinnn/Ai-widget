import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import "dotenv/config";
import pg from "pg";
const base = "http://127.0.0.1:3339/v1",
  dbUrl = process.env.TEST_DATABASE_URL;
if (!dbUrl || !new URL(dbUrl).pathname.endsWith("_test"))
  throw Error(
    "TEST_DATABASE_URL must identify a dedicated database ending in _test. Run db:setup there first.",
  );
const db = new pg.Pool({ connectionString: dbUrl });
const child = spawn(
  process.execPath,
  [
    "--import",
    "./tests/integration/transport.mjs",
    "dist/server/apps/api/src/main.js",
  ],
  {
    env: {
      ...process.env,
      PORT: "3339",
      DATABASE_URL: dbUrl,
      AI_PROVIDER: "openrouter",
      OPENROUTER_API_KEY: "transport-fixture",
      OPENROUTER_MODEL: "google/gemma-4-31b-it:free",
      RAZORPAY_KEY_ID: "rzp_test_fixture",
      RAZORPAY_KEY_SECRET: "fixture-secret",
      RAZORPAY_WEBHOOK_SECRET: "fixture-webhook",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "";
child.stdout.on("data", (s) => {
  logs = (logs + s).slice(-3000);
});
child.stderr.on("data", (s) => {
  logs = (logs + s).slice(-3000);
});
async function api(path, { token, method = "GET", body, headers = {} } = {}) {
  return fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function createSession() {
  const r = await api("/sessions", {
    method: "POST",
    body: { merchant: "frequency" },
  });
  assert.equal(r.status, 201);
  return (await r.json()).token;
}
async function message(token, text, id = randomUUID(), replaces) {
  const r = await api("/messages", {
    token,
    method: "POST",
    body: { clientMessageId: id, text, replaces },
  });
  assert.equal(r.status, 200);
  const events = (await r.text())
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
  assert.equal(events.at(-1).type, "done");
  return events;
}
const sign = (s, key) => createHmac("sha256", key).update(s).digest("hex");
try {
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw Error(logs);
    try {
      if ((await api("/health")).ok) break;
    } catch {}
    await pause(250);
  }
  // Remove previous fixture provider reservations from the dedicated test DB.
  await db.query("delete from quotas where bucket like 'openrouter-%'");
  const token = await createSession(),
    other = await createSession();
  assert.equal((await api("/cart")).status, 401);
  assert.equal(
    (
      await api("/sessions", {
        method: "POST",
        body: { merchant: "unregistered" },
      })
    ).status,
    400,
  );
  const wireless = await (
    await api("/products?q=wireless%20headphones&max=300000")
  ).json();
  assert.deepEqual(
    wireless.map((product) => product.id),
    ["wave", "studio"],
  );
  const search = await message(token, "search");
  assert.equal(
    search
      .filter((e) => e.type === "delta")
      .map((e) => e.text)
      .join("")
      .trim(),
    "Your shopping request is complete.",
  );
  assert.equal(search.at(-1).reply.text, "Your shopping request is complete.");
  assert.equal(search.at(-1).reply.products.length, 2);
  const getHistory = async (token) =>
    (await api("/messages", { token })).json();
  const [original] = await getHistory(token);
  assert.equal(
    (
      await api("/messages", {
        token: other,
        method: "POST",
        body: {
          clientMessageId: randomUUID(),
          text: "details",
          replaces: original.id,
        },
      })
    ).status,
    404,
  );
  assert.ok(
    (await api("/messages/" + original.id, { token: other, method: "DELETE" }))
      .ok,
  );
  assert.equal((await getHistory(token))[0].id, original.id);
  const editedId = randomUUID();
  await message(token, "details", editedId, original.id);
  await message(token, "details", editedId, original.id);
  const [edited] = await getHistory(token);
  assert.equal((await getHistory(token)).length, 1);
  assert.notEqual(edited.id, original.id);
  assert.equal(edited.prompt, "details");
  assert.ok(
    (await api("/messages/" + edited.id, { token, method: "DELETE" })).ok,
  );
  assert.deepEqual(await getHistory(token), []);
  assert.equal(
    (await message(token, "details")).at(-1).reply.products[0].id,
    "studio",
  );
  const id = randomUUID();
  await message(token, "add then fail", id);
  await message(token, "add then fail", id);
  assert.equal(
    (await (await api("/cart", { token })).json()).items[0].quantity,
    1,
  );
  assert.ok((await api("/messages", { token, method: "DELETE" })).ok);
  assert.deepEqual(await getHistory(token), []);
  assert.equal(
    (await (await api("/cart", { token })).json()).items[0].quantity,
    1,
  );
  await message(token, "quantity");
  assert.match((await message(token, "bag")).at(-1).reply.text, /complete/);
  await message(token, "remove");
  assert.equal((await (await api("/cart", { token })).json()).total, 0);
  const action = randomUUID();
  await Promise.all(
    Array.from({ length: 4 }, () =>
      api("/cart/studio", {
        token,
        method: "POST",
        body: { action, quantity: 1 },
      }),
    ),
  );
  assert.equal((await (await api("/cart", { token })).json()).total, 279900);
  assert.equal((await (await api("/cart", { token: other })).json()).total, 0);
  assert.equal(
    (
      await api("/cart/studio", {
        token,
        method: "PUT",
        body: { quantity: -1 },
      })
    ).status,
    400,
  );
  const attempt = randomUUID(),
    create = () =>
      api("/checkout", { token, method: "POST", body: { attempt } }).then((r) =>
        r.json(),
      );
  const order = await create();
  assert.equal(order.id, (await create()).id);
  assert.equal(order.amount, 279900);
  assert.equal(
    (await api("/orders/" + order.id, { token: other })).status,
    404,
  );
  const payment = order.order_id.replace("order_", "pay_"),
    path = "/orders/" + order.id + "/verify";
  assert.equal(
    (
      await api(path, {
        token,
        method: "POST",
        body: { payment, signature: "0".repeat(64) },
      })
    ).status,
    400,
  );
  const payload = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: payment,
          order_id: order.order_id,
          status: "captured",
          amount: 279900,
          currency: "INR",
        },
      },
    },
  };
  const headers = {
    "x-razorpay-signature": sign(JSON.stringify(payload), "fixture-webhook"),
    "x-razorpay-event-id": randomUUID(),
  };
  assert.equal(
    (
      await api("/webhooks/razorpay", {
        method: "POST",
        body: payload,
        headers: { "x-razorpay-signature": "00" },
      })
    ).status,
    400,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await api("/webhooks/razorpay", {
          method: "POST",
          body: payload,
          headers,
        })
      ).status,
      201,
    );
  const receipt = await api(path, {
    token,
    method: "POST",
    body: {
      payment,
      signature: sign(order.order_id + "|" + payment, "fixture-secret"),
    },
  });
  assert.equal((await receipt.json()).status, "paid");
  assert.equal((await (await api("/cart", { token })).json()).items.length, 0);
  assert.equal((await message(token, "quota")).at(-1).reply.mode, "catalogue");
  console.log(
    "PASS: all six model tools, streamed text, post-write provider failure, message replay, concurrent cart retries, private carts and orders, invalid quantities, test checkout, signature rejection, duplicate webhooks, capture and free-quota fallback.",
  );
  if (process.env.TEST_BROWSER_FIXTURE === "1") {
    const { checkoutJourney } = await import("../e2e/checkout-fixture.mjs");
    await checkoutJourney(base);
  }
} finally {
  child.kill();
  await db.end();
}
