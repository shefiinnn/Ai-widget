import "dotenv/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://frequency:localdev@127.0.0.1:55432/frequency",
  max: Number(process.env.DB_POOL_MAX || 20),
  connectionTimeoutMillis: 4000,
});
export const db = drizzle(pool);
