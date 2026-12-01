import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { randomBytes, createHash } from "node:crypto";
import { and, asc, eq, ilike, lte, or, sql } from "drizzle-orm";
import { db } from "../../../packages/db";
import { sessions, products, lines } from "../../../packages/db/schema";
import { z } from "zod";
const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function sessionToken() {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ token: hash(token) });
  return { token };
}
export async function visitor(auth?: string) {
  const token = auth?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!token) throw new UnauthorizedException();
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.token, hash(token)));
  if (!row) throw new UnauthorizedException();
  return row.id;
}
export function catalogue(query = "", maxPrice?: number) {
  const terms = query.trim().split(/\s+/).filter(Boolean);
  const matches = terms.map((term) => {
    const pattern = "%" + term.replace(/[%_\\]/g, "\\$&") + "%";
    return or(
      ilike(products.name, pattern),
      ilike(products.category, pattern),
      ilike(products.description, pattern),
    );
  });
  return db
    .select()
    .from(products)
    .where(
      and(
        ...matches,
        maxPrice === undefined
          ? undefined
          : lte(products.price, Math.min(maxPrice, 2147483647)),
      ),
    )
    .orderBy(asc(products.price))
    .limit(40);
}
export async function details(id: string) {
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) throw new NotFoundException("Product unavailable");
  return product;
}
export async function cart(
  session: string,
  queryDb: Pick<typeof db, "select"> = db,
) {
  const items = await queryDb
    .select({ product: products, quantity: lines.quantity })
    .from(lines)
    .innerJoin(products, eq(lines.product, products.id))
    .where(eq(lines.session, session))
    .orderBy(asc(products.id));
  return {
    items,
    total: items.reduce(
      (sum, row) => sum + row.quantity * row.product.price,
      0,
    ),
  };
}
export async function changeCart(
  session: string,
  product: string,
  quantity: number,
  operation: "set" | "add",
  action?: string,
) {
  z.number().int().min(0).max(20).parse(quantity);
  await details(product);
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${session},0))`,
    );
    if (action) {
      const inserted = await tx.execute(
        sql`insert into cart_actions(action,session) values(${action},${session}) on conflict do nothing returning action`,
      );
      if (!inserted.rowCount) return;
    }
    const key = and(eq(lines.session, session), eq(lines.product, product));
    const [current] = await tx.select().from(lines).where(key);
    const next = quantity + (operation === "add" ? current?.quantity || 0 : 0);
    if (next > 20) throw new BadRequestException("Maximum quantity is 20");
    if (next === (current?.quantity || 0)) return;
    await tx
      .update(sessions)
      .set({ revision: sql`revision + 1` })
      .where(eq(sessions.id, session));
    if (next === 0) await tx.delete(lines).where(key);
    else
      await tx
        .insert(lines)
        .values({ session, product, quantity: next })
        .onConflictDoUpdate({
          target: [lines.session, lines.product],
          set: { quantity: next },
        });
  });
  return cart(session);
}
