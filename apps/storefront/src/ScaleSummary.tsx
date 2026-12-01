import { ArrowUpRight } from "lucide-react";
export function ScaleSummary() {
  return (
    <a
      className="scaleSummary"
      href="#capacity"
      aria-label="Explore the one million messages per day design target"
    >
      <div>
        <small>Platform design target</small>
        <strong>
          1,000,000 <span>messages/day</span>
        </strong>
      </div>
      <div>
        <small>Average / second</small>
        <strong>11.57</strong>
      </div>
      <div>
        <small>Peak test / second</small>
        <strong>116</strong>
      </div>
      <span className="scaleLink">
        Explore capacity <ArrowUpRight size={17} />
      </span>
    </a>
  );
}
