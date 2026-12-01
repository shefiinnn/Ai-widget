import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../../packages/db";
import { orders, lines, sessions } from "../../../packages/db/schema";
import { cart } from "./commerce";
const key = process.env.RAZORPAY_KEY_ID;
const secret = process.env.RAZORPAY_KEY_SECRET;
if (key && !key.startsWith("rzp_test_"))
  throw Error("Only Razorpay test keys are accepted");
export const paymentsReady = Boolean(key && secret);
async function gateway(path: string, body?: unknown) {
  if (!paymentsReady)
    throw new ServiceUnavailableException(
      "Test checkout needs Razorpay test credentials.",
    );
  const result = await fetch("https://api.razorpay.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization:
        "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!result.ok)
    throw new ServiceUnavailableException("Razorpay Test Mode is unavailable.");
  return result.json();
}
export async function orderFor(session: string, id: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.session, session), eq(orders.id, id)));
  if (!order) throw new NotFoundException();
  return order;
}
export async function checkout(session: string, attempt: string) {
  if (!paymentsReady)
    throw new ServiceUnavailableException(
      "Test checkout needs Razorpay test credentials.",
    );
  const reserved = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${session},0))`,
    );
    const [sameAttempt] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.session, session), eq(orders.attempt, attempt)));
    if (sameAttempt) return { order: sameAttempt, fresh: false };
    const [owner] = await tx
      .select()
      .from(sessions)
      .where(eq(sessions.id, session));
    const [existing] = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.session, session),
          eq(orders.revision, owner.revision),
          eq(orders.status, "pending"),
        ),
      );
    if (existing) {
      // A process may stop between reserving a snapshot and storing its gateway ID.
      if (existing.gateway || Date.now() - existing.created.getTime() < 60000)
        return { order: existing, fresh: false };
      await tx
        .update(orders)
        .set({ status: "failed" })
        .where(eq(orders.id, existing.id));
    }
    const bag = await cart(session, tx);
    if (!bag.items.length) throw new BadRequestException("Your bag is empty.");
    const [order] = await tx
      .insert(orders)
      .values({
        attempt,
        session,
        revision: owner.revision,
        amount: bag.total,
        items: bag.items,
      })
      .returning();
    return { order, fresh: true };
  });
  let order = reserved.order;
  const fresh = reserved.fresh ? order : undefined;
  if (fresh) {
    try {
      const remote = await gateway("orders", {
        amount: order.amount,
        currency: "INR",
        receipt: fresh.id,
      });
      [order] = await db
        .update(orders)
        .set({ gateway: remote.id })
        .where(eq(orders.id, fresh.id))
        .returning();
    } catch (e) {
      await db
        .update(orders)
        .set({ status: "failed" })
        .where(eq(orders.id, fresh.id));
      throw e;
    }
  } else {
    if (!order.gateway || order.status !== "pending")
      throw new ConflictException("Start a new checkout attempt.");
  }
  return {
    id: order.id,
    order_id: order.gateway,
    amount: order.amount,
    key,
    currency: "INR",
  };
}
function signed(
  payload: Buffer | string,
  signature: string,
  signingKey: string,
) {
  const expected = createHmac("sha256", signingKey).update(payload).digest();
  const supplied = Buffer.from(signature, "hex");
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  )
    throw new BadRequestException("Invalid signature");
}
type Payment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
};
async function confirm(payment: Payment, event: string) {
  if (payment.status !== "captured" || payment.currency !== "INR") return;
  await db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.gateway, payment.order_id))
      .for("update");
    if (!order || order.amount !== payment.amount)
      throw new BadRequestException("Order mismatch");
    await tx.execute(
      sql`insert into payment_events(event,order_id) values(${event},${order.id}) on conflict do nothing`,
    );
    if (order.status === "paid") return;
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${order.session},0))`,
    );
    const [owner] = await tx
      .select()
      .from(sessions)
      .where(eq(sessions.id, order.session));
    if (owner.revision === order.revision) {
      await tx.delete(lines).where(eq(lines.session, order.session));
      await tx
        .update(sessions)
        .set({ revision: owner.revision + 1 })
        .where(eq(sessions.id, order.session));
    }
    await tx
      .update(orders)
      .set({ status: "paid" })
      .where(eq(orders.id, order.id));
  });
}
export async function verify(
  session: string,
  id: string,
  payment: string,
  signature: string,
) {
  const order = await orderFor(session, id);
  if (!order.gateway || !secret) throw new BadRequestException();
  signed(order.gateway + "|" + payment, signature, secret);
  const record = await gateway("payments/" + encodeURIComponent(payment));
  if (record.order_id !== order.gateway) throw new BadRequestException();
  await confirm(record, record.id);
  return orderFor(session, id);
}
export async function reconcile(session: string, id: string) {
  const order = await orderFor(session, id);
  if (order.status === "pending" && order.gateway) {
    const remote = await gateway(
      "orders/" + encodeURIComponent(order.gateway) + "/payments",
    );
    for (const p of remote.items || [])
      if (p.order_id === order.gateway && p.status === "captured")
        await confirm(p, p.id);
  }
  return orderFor(session, id);
}
export async function webhook(raw: Buffer, signature: string, event: string) {
  const signing = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!signing || !paymentsReady) throw new ServiceUnavailableException();
  signed(raw, signature, signing);
  const parsed = JSON.parse(raw.toString());
  if (parsed.event === "payment.captured")
    await confirm(
      parsed.payload.payment.entity,
      event || parsed.payload.payment.entity.id,
    );
  return { received: true };
}
