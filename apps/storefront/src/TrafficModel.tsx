import { useState } from "react";
const scenarios = [
  {
    label: "Daily average",
    rate: 1000000 / 86400,
    explanation: "One million turns spread evenly over 24 hours.",
  },
  {
    label: "Busy hour",
    rate: 200000 / 3600,
    explanation: "A scenario where 20% of daily arrivals fall within one hour.",
  },
  {
    label: "10× peak",
    rate: 116,
    explanation:
      "The peak test rounds ten times the daily average to 116 turns per second.",
  },
];
export function TrafficModel() {
  const [selected, setSelected] = useState(2),
    [duration, setDuration] = useState(5);
  const s = scenarios[selected];
  return (
    <section className="trafficModel">
      <div>
        <p className="overline">Capacity planner</p>
        <h2>When traffic peaks</h2>
        <p>{s.explanation}</p>
        <div className="filters">
          {scenarios.map((entry, i) => (
            <button
              key={entry.label}
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <label htmlFor="duration">
          Mean response duration <strong>{duration} seconds</strong>
        </label>
        <input
          id="duration"
          type="range"
          min={1}
          max={20}
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
        />
      </div>
      <div className="estimate" aria-live="polite">
        <small>Estimated responses in flight</small>
        <strong>{Math.round(s.rate * duration).toLocaleString()}</strong>
        <p>
          {s.rate.toFixed(2)} turns/sec × {duration} seconds
        </p>
      </div>
    </section>
  );
}
