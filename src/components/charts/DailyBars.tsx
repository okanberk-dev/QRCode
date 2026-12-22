/**
 * Thirty days of ratings as a strip of thin bars, for table rows: shows at a
 * glance whether a branch is active, quiet or stopped. `max` is shared by all
 * rows, so branches can be compared. Plain SVG, drawn on the server too.
 */
export function DailyBars({
  values,
  max,
  label,
  className = '',
}: {
  values: number[];
  /** Highest day among the rows shown together. */
  max: number;
  /** What the strip says, in words (read by screen readers). */
  label: string;
  className?: string;
}) {
  const step = 4;
  const height = 32;
  const width = values.length * step - 1;
  const top = Math.max(1, max);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      className={`block h-8 ${className}`}
    >
      {values.map((value, index) => {
        // Days without a rating keep a hairline, so the days stay countable.
        const h = value > 0 ? Math.max(3, (value / top) * height) : 1.5;
        return (
          <rect
            key={index}
            x={index * step}
            y={height - h}
            width={step - 1}
            height={h}
            rx={value > 0 ? 1 : 0}
            fill={value > 0 ? 'var(--color-pn-ink, #111110)' : '#D9D9D9'}
          />
        );
      })}
    </svg>
  );
}

export default DailyBars;
