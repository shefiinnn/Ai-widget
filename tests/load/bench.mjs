import "dotenv/config";
import { spawn, execFileSync } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { existsSync } from "node:fs";
const profiles = {
  smoke: [12, 10, 500],
  "one-second": [116, 1, 5000],
  baseline: [12, 900, 5000],
  busy: [56, 3600, 5000],
  peak: [116, 1800, 5000],
  slow: [116, 60, 15000],
  verify: [116, 120, 5000],
  million: [116, 1_000_000 / 116, 5000],
};
const profile = process.argv[2] || "smoke";
if (!Object.hasOwn(profiles, profile))
  throw Error(
    "Choose smoke, one-second, baseline, busy, peak, slow, verify or million.",
  );
if (!existsSync("dist/server/apps/api/src/main.js"))
  throw Error("Run pnpm build:api first.");
const [rate, seconds, delay] = profiles[profile];
const targetCount = profile === "million" ? 1_000_000 : rate * seconds;
const database =
  process.env.BENCH_DATABASE_URL ||
  "postgresql://frequency:localdev@127.0.0.1:55432/frequency_bench";
if (!new URL(database).pathname.endsWith("_bench"))
  throw Error("Use a dedicated database ending in _bench.");
const port = Number(process.env.BENCH_PORT || 3302);
const replicas = Number(
  process.env.BENCH_REPLICAS ||
    (["one-second", "peak", "million"].includes(profile) ? 2 : 1),
);
if (!Number.isInteger(replicas) || replicas < 1 || replicas > 4)
  throw Error("Choose 1 to 4 replicas.");
const host = process.env.BENCH_HOST || "127.0.0.1";
if (
  !/^(127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/.test(
    host,
  )
)
  throw Error(
    "BENCH_HOST must be loopback or a specific private IPv4 address.",
  );
const bases = Array.from(
  { length: replicas },
  (_, i) => "http://" + host + ":" + (port + i) + "/v1",
);
const env = {
  ...process.env,
  DATABASE_URL: database,
  AI_PROVIDER: "simulator",
  SIMULATOR_DELAY_MS: String(delay),
  PORT: String(port),
  HOST: host,
  DB_POOL_MAX: String(Math.floor(20 / replicas)),
  OPENROUTER_API_KEY: "",
  GROQ_API_KEY: "",
  RAZORPAY_KEY_ID: "",
  RAZORPAY_KEY_SECRET: "",
};
for (const base of bases) {
  const alive = await fetch(base + "/health").then(
    () => true,
    () => false,
  );
  if (alive) throw Error("Benchmark port already in use.");
}
execFileSync(process.execPath, ["--import", "tsx", "packages/db/setup.ts"], {
  env,
  stdio: "inherit",
});
const servers = bases.map((_, index) =>
  spawn(process.execPath, ["dist/server/apps/api/src/main.js"], {
    env: { ...env, PORT: String(port + index) },
    stdio: "inherit",
  }),
);
let generator;
process.on("SIGINT", () => {
  generator?.kill();
  servers.forEach((api) => api.kill());
  process.exitCode = 130;
});
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (servers.some((api) => api.exitCode !== null))
      throw Error("API stopped");
    try {
      ready = (
        await Promise.all(
          bases.map(async (base) => (await fetch(base + "/health")).ok),
        )
      ).every(Boolean);
    } catch {}
    if (ready) break;
    await pause(250);
  }
  if (!ready) throw Error("Simulator readiness timeout");
  generator = spawn(process.execPath, ["tests/load/run.mjs"], {
    env: {
      ...env,
      LOAD_API: bases.join(","),
      RATE: String(rate),
      SECONDS: String(seconds),
      MESSAGE_COUNT: String(targetCount),
      RUN_NAME: process.env.BENCH_RUN_NAME || profile,
    },
    stdio: "inherit",
  });
  const code = await new Promise((resolve) => generator.once("exit", resolve));
  process.exitCode = code || 0;
} finally {
  servers.forEach((api) => api.kill());
}
