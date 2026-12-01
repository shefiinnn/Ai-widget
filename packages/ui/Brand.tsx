export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <span aria-hidden="true" className="soundmark">
        {[10, 20, 29, 18, 10].map((height, i) => (
          <i key={i} style={{ height }} />
        ))}
      </span>
      {!compact && "Frequency"}
    </span>
  );
}
