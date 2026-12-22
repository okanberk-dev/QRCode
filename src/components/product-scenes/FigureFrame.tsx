'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';

/**
 * Frame of an animated product scene. The scene runs only while it is on
 * screen; the first time it scrolls into view it restarts from its first
 * frame so the reader sees the whole story. A visible pause button covers
 * WCAG 2.2.2 (reduced motion hides it, scenes are still then).
 *
 * With a `number` it is a blog figure (numbered caption below); without one
 * it is a page scene with no caption — the page prints the text next to it.
 */
export function FigureFrame({
  stageClass,
  lang,
  number,
  caption,
  children,
}: {
  stageClass: string;
  lang: 'tr' | 'en';
  number?: number;
  caption: ReactNode;
  children: ReactNode;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const restarted = useRef(false);
  const [inView, setInView] = useState(true);
  const [paused, setPaused] = useState(false);
  const tr = lang === 'tr';

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        setInView(visible);
        if (visible && !restarted.current) {
          restarted.current = true;
          try {
            el.getAnimations({ subtree: true }).forEach((a) => {
              a.currentTime = 0;
            });
          } catch {
            // getAnimations is missing in very old browsers; the scene just keeps running.
          }
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const playing = inView && !paused;
  const toggleLabel = paused
    ? tr
      ? 'Animasyonu oynat'
      : 'Play animation'
    : tr
      ? 'Animasyonu duraklat'
      : 'Pause animation';

  const shell = (
      <div className="bf-shell">
        <span className="bf-badge" aria-hidden="true">
          {tr ? 'Örnek ekran' : 'Sample screen'}
        </span>
        <button type="button" className="bf-toggle" onClick={() => setPaused((p) => !p)} aria-label={toggleLabel} title={toggleLabel}>
          {paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}
        </button>
        <div
          ref={stageRef}
          className={`bf-stage ${stageClass}`}
          data-play={playing ? 'true' : 'false'}
          data-l={lang}
          aria-hidden="true"
        >
          {children}
        </div>
      </div>
  );

  if (number === undefined) return <div className="bf-figure bf-figure--page">{shell}</div>;

  return (
    <figure className="bf-figure not-prose">
      {shell}
      <figcaption className="bf-caption">
        <span className="bf-caption__num">{tr ? `Şekil ${number}` : `Figure ${number}`}</span>
        <span>{caption}</span>
      </figcaption>
    </figure>
  );
}
