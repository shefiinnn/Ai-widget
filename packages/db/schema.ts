import {
  pgTable,
  text,
  integer,
  jsonb,
  timestamp,
  primaryKey,
  uuid,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { Product, Reply } from "../contracts";
export const sessions = pgTable("sessions", {
  id: uuid().primaryKey().defaultRandom(),
  revision: integer().notNull().default(0),
  token: text().unique().notNull(),
  created: timestamp().defaultNow().notNull(),
});
export const products = pgTable("products", {
  id: text().primaryKey(),
  name: text().notNull(),
  category: text().notNull(),
  finish: text().notNull(),
  price: integer().notNull(),
  description: text().notNull(),
  image: text().notNull(),
});
export const lines = pgTable(
  "lines",
  {
    session: uuid()
      .notNull()
      .references(() => sessions.id),
    product: text()
      .notNull()
      .references(() => products.id),
    quantity: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.session, t.product] })],
);
export const turns = pgTable(
  "turns",
  {
    id: uuid().primaryKey().defaultRandom(),
    session: uuid()
      .notNull()
      .references(() => sessions.id),
    client: uuid().notNull(),
    prompt: text().notNull(),
    reply: jsonb().$type<Reply>(),
    created: timestamp().defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex().on(t.session, t.client),
    index().on(t.session, t.created),
  ],
);
export const orders = pgTable(
  "orders",
  {
    id: uuid().primaryKey().defaultRandom(),
    session: uuid()
      .notNull()
      .references(() => sessions.id),
    revision: integer().notNull().default(0),
    created: timestamp().notNull().defaultNow(),
    attempt: uuid().notNull(),
    amount: integer().notNull(),
    items: jsonb().$type<{ product: Product; quantity: number }[]>().notNull(),
    gateway: text().unique(),
    status: text().notNull().default("pending"),
  },
  (t) => [uniqueIndex().on(t.session, t.attempt)],
);
export const quotas = pgTable("quotas", {
  bucket: text().primaryKey(),
  calls: integer().notNull(),
  tokens: integer().notNull(),
});
