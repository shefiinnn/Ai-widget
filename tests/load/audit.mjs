import "dotenv/config";
import pg from "pg";
import { writeFile } from "node:fs/promises";

// Run immediately after the benchmark, before creating any more sessions in this DB.
const url =
  process.env.BENCH_DATABASE_URL ||
  "postgresql://frequency:localdev@127.0.0.1:55432/frequency_bench";
if (!new URL(url).pathname.endsWith("_bench"))
  throw Error("Use a dedicated benchmark database.");
const pool = new pg.Pool({ connectionString: url });
const name = process.argv[2] || "latest";
if (!/^[a-z0-9_-]+$/i.test(name)) throw Error("Invalid report name.");
try {
  const result = await pool.query(`WITH cohort AS (
   SELECT id FROM sessions ORDER BY created DESC, id LIMIT 64
 )
 SELECT (SELECT count(*)::int FROM cohort) AS sessions,
   count(*)::int AS accepted, count(reply)::int AS persisted,
   count(DISTINCT(t.session,t.client))::int AS unique_keys,
   count(*) FILTER(WHERE reply->>'mode'='simulator')::int AS simulated,
   min(t.created) AS first_accepted, max(t.created) AS last_accepted,
   (SELECT round(pg_total_relation_size('turns')::numeric / nullif(count(*),0))::int FROM turns) AS bytes_per_turn
 FROM turns t JOIN cohort c ON c.id=t.session`);
  const audit = result.rows[0];
  await writeFile(
    "tests/load/results/" + name + "-db-audit.json",
    JSON.stringify(audit, null, 2) + "\n",
  );
  console.log(audit);
  if (
    audit.sessions !== 64 ||
    audit.persisted !== audit.accepted ||
    audit.unique_keys !== audit.accepted
  )
    process.exitCode = 1;
} finally {
  await pool.end();
}
