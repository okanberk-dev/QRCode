/**
 * Pure helpers for the decorative three.js scenes on the marketing site
 * (CLAUDE.md §50). No DOM access and no `three` import here, so the logic is
 * unit-tested in Node (tests/three-support.test.ts) and stays out of the
 * three chunk.
 */

/**
 * How a decorative scene runs on this device:
 * - `animate`: full animation loop (paused off-screen / in hidden tabs)
 * - `static`: one rendered frame, no loop (reduced motion, weak CPUs)
 * - `off`: never load three; the server-rendered fallback stays
 */
export type ThreeMode = 'animate' | 'static' | 'off';

export interface ThreeEnvironment {
  /** `window.WebGL2RenderingContext` exists (three r163+ is WebGL2-only). */
  webgl2: boolean;
  /** `prefers-reduced-motion: reduce`. */
  reducedMotion: boolean;
  /** `navigator.connection.saveData`. */
  saveData: boolean;
  /** `navigator.connection.effectiveType` (Chromium only). */
  effectiveType?: string | null;
  /** `navigator.deviceMemory` in GB (Chromium only). */
  deviceMemory?: number | null;
  /** `navigator.hardwareConcurrency`. */
  hardwareConcurrency?: number | null;
  /** The host's `media` query (e.g. desktop only). Absent = no restriction. */
  mediaMatches?: boolean;
}

export function decideThreeMode(env: ThreeEnvironment): ThreeMode {
  if (!env.webgl2) return 'off';
  if (env.mediaMatches === false) return 'off';
  // Data saver / very slow links: the three chunk is ~110 KB brotli — never
  // spend it on decoration.
  if (env.saveData) return 'off';
  if (env.effectiveType === '2g' || env.effectiveType === 'slow-2g') return 'off';
  if (typeof env.deviceMemory === 'number' && env.deviceMemory > 0 && env.deviceMemory < 2) {
    return 'off';
  }
  if (env.reducedMotion) return 'static';
  if (
    typeof env.hardwareConcurrency === 'number' &&
    env.hardwareConcurrency > 0 &&
    env.hardwareConcurrency < 4
  ) {
    return 'static';
  }
  return 'animate';
}

/**
 * Software rasterisers (no GPU): SwiftShader, llvmpipe/softpipe, the Windows
 * basic render driver. Headless browsers, crawlers' renderers and
 * GPU-blocklisted machines report these. Drawing a full-screen scene on the
 * CPU every frame costs far more than the decoration is worth, so these get
 * the static fallback. Capability-based, not user-agent based: every visitor
 * receives the same HTML.
 */
export function isSoftwareRenderer(renderer: string | null | undefined): boolean {
  if (!renderer) return false;
  return /swiftshader|llvmpipe|softpipe|software|basic render driver|mesa offscreen/i.test(renderer);
}

/** Device pixel ratio cap: sharp enough, but never 3× fill-rate on phones. */
export function capPixelRatio(devicePixelRatio: number, viewportWidth: number): number {
  const dpr =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const cap = viewportWidth < 768 ? 1.5 : 2;
  return Math.min(dpr, cap);
}

/**
 * Frame pacing: draw only when at least one frame interval has passed since
 * the last drawn frame (a 2 ms slack absorbs rAF jitter, so a 60 Hz display
 * capped at 30 fps draws every second callback, not every third).
 */
export function shouldDrawFrame(nowMs: number, lastDrawMs: number, maxFps: number): boolean {
  if (!(maxFps > 0) || !Number.isFinite(maxFps)) return true;
  if (!lastDrawMs) return true;
  return nowMs - lastDrawMs >= 1000 / maxFps - 2;
}
