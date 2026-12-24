'use client';

import { useEffect, useState } from 'react';

type Piece = { i: number; angle: number; distance: number; delay: number; size: number; rot: number };

const COLORS = ['#C6F24E', '#0A0A0A', '#A8D62E', '#EAF9B8', '#FFFFFF'];

/** One burst when the QR code is ready; nothing under reduced motion. Keyframes: `confettiFly` (globals.css). */
export default function Confetti() {
  // Drawn once on mount: a second pass must not give the pieces new paths mid-flight.
  const [pieces, setPieces] = useState<Piece[]>([]);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setPieces(
      Array.from({ length: 40 }, (_, i) => ({
        i,
        angle: (i / 40) * 360 + Math.random() * 20 - 10,
        distance: 180 + Math.random() * 220,
        delay: Math.random() * 80,
        size: 6 + Math.random() * 6,
        rot: Math.random() * 720 - 360,
      })),
    );
    const timer = setTimeout(() => setPieces([]), 1400);
    return () => clearTimeout(timer);
  }, []);

  if (pieces.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.i}
          className="absolute left-1/2 top-1/2"
          style={{
            width: p.size,
            height: p.size * 0.4,
            background: COLORS[p.i % COLORS.length],
            transform: 'translate(-50%, -50%)',
            borderRadius: 2,
            animation: `confettiFly 1000ms cubic-bezier(0.2, 0.8, 0.2, 1) ${p.delay}ms forwards`,
            ['--cf-x' as string]: `${Math.cos((p.angle * Math.PI) / 180) * p.distance}px`,
            ['--cf-y' as string]: `${Math.sin((p.angle * Math.PI) / 180) * p.distance}px`,
            ['--cf-rot' as string]: `${p.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}
