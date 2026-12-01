import "dotenv/config";
import { spawn, execFileSync } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { existsSync } from "node:fs";
const profiles = {
  smoke: [12, 10, 500],
  baseline: [12, 900, 5000],
  busy: [56, 3600, 5000],
  peak: [116, 1800, 5000],
  slow: [116, 60, 15000],
  verify: [116, 120, 5000],
};
const profile = process.argv[2] || "smoke";
if (!Object.hasOwn(profiles, profile))
  throw Error("Choose smoke, baseline, busy, peak, slow or verify.");
if (!existsSync("dist/server/apps/api/src/main.js"))
  throw Error("Run pnpm build:api first.");
const [rate, seconds, delay] = profiles[profile];
const database =
  process.env.BENCH_DATABASE_URL ||
  "postgresql://frequency:localdev@127.0.0.1:55432/frequency_bench";
if (!new URL(database).pathname.endsWith("_bench"))
  throw Error("Use a dedicated database ending in _bench.");
const port = Number(process.env.BENCH_PORT || 3302);
const base = "http://127.0.0.1:" + port + "/v1";
const env = {
  ...process.env,
  DATABASE_URL: database,
  AI_PROVIDER: "simulator",
  SIMULATOR_DELAY_MS: String(delay),
  PORT: String(port),
  HOST: "127.0.0.1",
  OPENROUTER_API_KEY: "",
  GROQ_API_KEY: "",
  RAZORPAY_KEY_ID: "",
  RAZORPAY_KEY_SECRET: "",
};
const alive = await fetch(base + "/health").then(
  () => true,
  () => false,
);
if (alive) throw Error("Benchmark port already in use.");
execFileSync(process.execPath, ["--import", "tsx", "packages/db/setup.ts"], {
  env,
  stdio: "inherit",
});
const api = spawn(process.execPath, ["dist/server/apps/api/src/main.js"], {
  env,
  stdio: "inherit",
});
let generator;
process.on("SIGINT", () => {
  generator?.kill();
  api.kill();
  process.exitCode = 130;
});
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (api.exitCode !== null) throw Error("API stopped");
    try {
      ready = (await fetch(base + "/health")).ok;
    } catch {}
    if (ready) break;
    await pause(250);
  }
  if (!ready) throw Error("Simulator readiness timeout");
  generator = spawn(process.execPath, ["tests/load/run.mjs"], {
    env: {
      ...env,
      LOAD_API: base,
      RATE: String(rate),
      SECONDS: String(seconds),
      RUN_NAME: profile,
    },
    stdio: "inherit",
  });
  const code = await new Promise((resolve) => generator.once("exit", resolve));
  process.exitCode = code || 0;
} finally {
  api.kill();
}
