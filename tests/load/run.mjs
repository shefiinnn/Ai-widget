import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { writeFile, mkdir } from "node:fs/promises";
import { cpus, totalmem, platform } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
const bases = (process.env.LOAD_API || "http://localhost:3002/v1").split(",");
const base = bases[0];
const rate = Number(process.env.RATE || 116),
  seconds = Number(process.env.SECONDS || 60);
const offered = Number(process.env.MESSAGE_COUNT || Math.round(rate * seconds));
if (
  !(
    rate > 0 &&
    Number.isFinite(rate) &&
    Number.isSafeInteger(offered) &&
    offered > 0
  )
)
  throw Error("Provide a positive rate and a positive whole message count.");
const name = process.env.RUN_NAME || "local";
if (!/^[a-z0-9_-]+$/i.test(name)) throw Error("Invalid RUN_NAME");
for (const target of bases) {
  if ((await (await fetch(target + "/health")).json()).provider !== "simulator")
    throw Error("Benchmark requires simulator mode on every replica");
}
const tokens = await Promise.all(
  Array.from({ length: 64 }, async () => {
    const r = await fetch(base + "/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ merchant: "frequency" }),
    });
    return (await r.json()).token;
  }),
);
const durations = [],
  first = [],
  cartTimes = [],
  errors = [];
let active = 0,
  peak = 0,
  missed = 0,
  cartFailures = 0,
  launchLag = 0;
let errorCount = 0;
const arrivalWindowMs = (offered / rate) * 1000;
let dispatchedInWindow = 0;
let firstEventInWindow = 0;
let completedInWindow = 0;
async function turn(i) {
  const target = bases[(i + Math.floor(i / 64)) % bases.length];
  const start = performance.now();
  if (start < arrivalDeadline) dispatchedInWindow++;
  active++;
  peak = Math.max(peak, active);
  try {
    const headers = {
      "Content-Type": "application/json",
      Authorization: "Bearer " + tokens[i % 64],
    };
    const r = await fetch(target + "/messages", {
      method: "POST",
      headers,
      body: JSON.stringify({
        clientMessageId: crypto.randomUUID(),
        text: i % 10 === 0 ? "benchmark cart" : "headphones",
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!r.ok) throw Error("HTTP " + r.status);
    let buffer = "",
      done = false,
      firstSeen = false;
    for await (const chunk of r.body) {
      buffer += Buffer.from(chunk).toString();
      let line;
      while ((line = buffer.indexOf("\n")) >= 0) {
        const event = JSON.parse(buffer.slice(0, line));
        buffer = buffer.slice(line + 1);
        if (!firstSeen) {
          const receivedAt = performance.now();
          first.push(receivedAt - start);
          if (receivedAt < arrivalDeadline) firstEventInWindow++;
          firstSeen = true;
        }
        if (event.type === "done" && event.reply.mode === "simulator")
          done = true;
      }
    }
    if (!done) throw Error("Missing completion");
    const completedAt = performance.now();
    durations.push(completedAt - start);
    if (completedAt < arrivalDeadline) completedInWindow++;
    if (i % 20 === 0) {
      const time = performance.now();
      try {
        const r = await fetch(target + "/cart", {
          headers,
          signal: AbortSignal.timeout(10000),
        });
        await r.text();
        if (r.ok) cartTimes.push(performance.now() - time);
        else cartFailures++;
      } catch {
        cartFailures++;
      }
    }
  } catch (e) {
    errorCount++;
    if (errors.length < 3) errors.push(String(e));
  } finally {
    active--;
  }
}
async function stats() {
  try {
    const rows = await Promise.all(
      bases.map(async (target) => {
        const r = await fetch(target + "/benchmark/stats");
        if (!r.ok) throw Error("metrics unavailable");
        return r.json();
      }),
    );
    return rows.reduce(
      (sum, r) => ({
        rss: sum.rss + r.rss,
        pool: sum.pool + r.pool,
        waiting: sum.waiting + r.waiting,
        cpu: {
          user: sum.cpu.user + r.cpu.user,
          system: sum.cpu.system + r.cpu.system,
        },
      }),
      { rss: 0, pool: 0, waiting: 0, cpu: { user: 0, system: 0 } },
    );
  } catch {
    return null;
  }
}
const startStats = await stats();
const samples = [];
const sampling = startStats
  ? setInterval(() => {
      stats().then((value) => {
        if (value) samples.push(value);
      });
    }, 2000)
  : undefined;
const start = performance.now(),
  jobs = new Set();
const arrivalDeadline = start + arrivalWindowMs;
// Dispatch all arrivals that became due during one operating-system timer tick.
// On Windows, sleeping once for every overdue arrival can create permanent lag.
let next = 0;
const status = () => ({
  offered,
  dispatched: next - missed,
  completed: durations.length,
  errors: errorCount,
  dropped: missed,
  active,
});
const progress = setInterval(
  () => console.log(JSON.stringify(status())),
  60_000,
);
while (next < offered) {
  const now = performance.now();
  const due = Math.min(offered, Math.floor(((now - start) * rate) / 1000) + 1);
  while (next < due) {
    const index = next++;
    const lag = now - (start + (index * 1000) / rate);
    launchLag = Math.max(launchLag, lag);
    if (lag > 1000) {
      missed++;
      continue;
    }
    const job = turn(index).finally(() => jobs.delete(job));
    jobs.add(job);
  }
  if (next < offered)
    await delay(Math.max(1, start + (next * 1000) / rate - performance.now()));
}
await Promise.all(jobs);
clearInterval(sampling);
clearInterval(progress);
const endStats = await stats();
let revision = "unknown";
try {
  revision = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
  }).trim();
} catch {}
const p95 = (a) =>
  Math.round(a.sort((a, b) => a - b)[Math.floor(a.length * 0.95)] || 0);
const report = {
  replicas: bases.length,
  targets: bases,
  revision,
  simulatorDelayMs: Number(process.env.SIMULATOR_DELAY_MS || 5000),
  server:
    startStats && endStats
      ? {
          peakRssMiB: Math.round(
            Math.max(endStats.rss, ...samples.map((s) => s.rss)) / 2 ** 20,
          ),
          cpuSeconds: Math.round(
            (endStats.cpu.user +
              endStats.cpu.system -
              startStats.cpu.user -
              startStats.cpu.system) /
              1e6,
          ),
          peakPoolConnections: Math.max(
            endStats.pool,
            ...samples.map((s) => s.pool),
          ),
          maxPoolWaiters: Math.max(
            endStats.waiting,
            ...samples.map((s) => s.waiting),
          ),
        }
      : null,
  date: new Date().toISOString(),
  mode: "simulator",
  rate,
  seconds,
  offered,
  dispatchedInWindow,
  firstEventInWindow,
  completedInWindow,
  completed: durations.length,
  errors: errorCount,
  dropped: missed,
  peakActive: peak,
  p95TurnMs: p95(durations),
  p95FirstEventMs: p95(first),
  p95CartReadMs: p95(cartTimes),
  cartFailures,
  maxLaunchLagMs: Math.round(launchLag),
  elapsedSeconds: (performance.now() - start) / 1000,
  host: {
    cpu: cpus()[0].model,
    logicalCPUs: cpus().length,
    memoryGiB: Math.round(totalmem() / 2 ** 30),
    platform: platform(),
  },
  sampleErrors: errors.slice(0, 3),
};
await mkdir("tests/load/results", { recursive: true });
await writeFile(
  "tests/load/results/" + name + ".json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(report);
if (missed || errorCount || cartFailures || durations.length !== offered)
  process.exitCode = 1;
