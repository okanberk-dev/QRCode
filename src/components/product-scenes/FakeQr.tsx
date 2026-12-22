import type { ReactNode } from 'react';

/**
 * Decorative QR-like pattern for illustrated screens. It encodes nothing, so
 * nobody can scan a sample screen and land on a real page.
 */
export function FakeQr({ size = 132 }: { size?: number }) {
  const n = 21;
  const cell = size / n;
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x * cell} y={y * cell} width={7 * cell} height={7 * cell} fill="#0A0A0A" />
      <rect x={(x + 1) * cell} y={(y + 1) * cell} width={5 * cell} height={5 * cell} fill="#FFFFFF" />
      <rect x={(x + 2) * cell} y={(y + 2) * cell} width={3 * cell} height={3 * cell} fill="#0A0A0A" />
    </g>
  );
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  const modules: ReactNode[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (inFinder(x, y)) continue;
      if ((x * 7 + y * 13 + x * y) % 5 < 2) {
        modules.push(<rect key={`${x}:${y}`} x={x * cell} y={y * cell} width={cell} height={cell} fill="#0A0A0A" />);
      }
    }
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="presentation" className="block">
      <rect width={size} height={size} fill="#FFFFFF" />
      {modules}
      {finder(0, 0)}
      {finder(n - 7, 0)}
      {finder(0, n - 7)}
    </svg>
  );
}
