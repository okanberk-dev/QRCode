// Geometry of the day line: minutes after midnight → percent of the lane.
export interface LineAxis {
  from: number;
  to: number;
}

export function linePercent(minute: number, axis: LineAxis): number {
  const span = Math.max(60, axis.to - axis.from);
  return Math.min(100, Math.max(0, ((minute - axis.from) / span) * 100));
}

const STEPS = [60, 120, 180, 240, 360];

export interface LineTick {
  minute: number;
  at: number;
  /** Also written on a short lane (phones, small laptops), where fewer hours fit. */
  narrow: boolean;
  /** Too close to the "now" label to be written (wide / narrow lane). */
  hidden: boolean;
  hiddenNarrow: boolean;
}

/** Whole hours to write over the lanes: at most 12 on a long lane, 6 on a short one. */
export function lineTicks(axis: LineAxis, now: number): LineTick[] {
  const span = axis.to - axis.from;
  const pick = (most: number) => STEPS.find((step) => span / step <= most) ?? 720;
  const wide = pick(12);
  // The short lane's hours are a selection of the written ones.
  const narrow = [...STEPS, 720].find((step) => step % wide === 0 && span / step <= 6) ?? 720;
  const at = linePercent(now, axis);
  const ticks: LineTick[] = [];
  for (let minute = Math.ceil(axis.from / wide) * wide; minute <= axis.to; minute += wide) {
    const x = linePercent(minute, axis);
    ticks.push({
      minute,
      at: x,
      narrow: minute % narrow === 0,
      hidden: Math.abs(x - at) < 7,
      hiddenNarrow: Math.abs(x - at) < 14,
    });
  }
  return ticks;
}
