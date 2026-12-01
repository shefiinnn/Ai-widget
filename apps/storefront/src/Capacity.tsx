import { useQuery } from "@tanstack/react-query";
import { TrafficModel } from "./TrafficModel";
type Run = {
  offered: number;
  completed: number;
  rate: number;
  seconds: number;
  p95TurnMs: number;
  dropped: number;
  errors: number;
  peakActive: number;
};
export function Capacity() {
  const run = useQuery({
    queryKey: ["benchmark"],
    queryFn: async () => {
      const r = await fetch("/benchmark.json");
      if (!r.ok || !r.headers.get("content-type")?.includes("json"))
        return null;
      return (await r.json()) as Run;
    },
  });
  return (
    <main className="capacity">
      <p className="overline">System capacity</p>
      <h1>
        One million
        <br />
        messages a day.
      </h1>
      <p className="intro">
        The design target counts each unique inbound shopper message once.
        Traffic peaks determine how many responses the API must handle at the
        same time.
      </p>
      <div className="metricGrid">
        {[
          ["1,000,000", "Messages / day"],
          ["11.57", "Average / second"],
          ["41,667", "Average / hour"],
          ["30 million", "Messages / 30 days"],
        ].map(([v, k]) => (
          <article key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </article>
        ))}
      </div>
      <TrafficModel />
      <h2>Peak traffic test</h2>
      <p>
        The peak workload schedules 116 turns per second, approximately ten
        times the daily average. Each request passes through NestJS and
        PostgreSQL with a delayed local model simulator. Free OpenRouter models
        serve the live demonstration.
      </p>
      {run.data && (
        <div className="benchmark">
          <p className="overline">Recorded simulator run</p>
          <h3>{run.data.completed.toLocaleString()} completed turns</h3>
          <p>
            {run.data.rate} offered/sec over {run.data.seconds} seconds ·{" "}
            {run.data.peakActive} peak in flight · {run.data.p95TurnMs} ms p95 ·{" "}
            {run.data.errors} errors · {run.data.dropped} dropped arrivals.
          </p>
        </div>
      )}
    </main>
  );
}
