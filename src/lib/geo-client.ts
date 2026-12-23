/**
 * The phone's position, once (client only; CLAUDE.md §68). The first reading
 * is often a rough guess from the network, so a few seconds of readings are
 * compared and the most precise one is used.
 */
export interface PhonePosition {
  lat: number;
  lng: number;
  /** Metres it may be off by. */
  accuracy: number;
}

/** `refused`: the person or the phone does not allow it. `unavailable`: allowed, but nothing was found. */
export type PositionAnswer = PhonePosition | 'refused' | 'unavailable';

/** Precise enough to stop looking. */
const GOOD_M = 35;
/** After the first reading, this long for a better one. */
const BETTER_MS = 6_000;
/** Nothing at all, not even an answer to the browser's question. */
const GIVE_UP_MS = 60_000;

export function readPhonePosition(): Promise<PositionAnswer> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return Promise.resolve('unavailable');
  return new Promise((resolve) => {
    let best: PhonePosition | null = null;
    let watch: number | null = null;
    let better: number | undefined;
    let over = false;
    const finish = (answer: PositionAnswer) => {
      if (over) return;
      over = true;
      window.clearTimeout(better);
      window.clearTimeout(giveUp);
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      resolve(answer);
    };
    const giveUp = window.setTimeout(() => finish(best ?? 'unavailable'), GIVE_UP_MS);
    watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const next = { lat: coords.latitude, lng: coords.longitude, accuracy: Math.max(0, coords.accuracy) };
        const first = best === null;
        if (best === null || next.accuracy < best.accuracy) best = next;
        if (best.accuracy <= GOOD_M) return finish(best);
        if (first) better = window.setTimeout(() => finish(best!), BETTER_MS);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) finish('refused');
        else if (!best) finish('unavailable');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
    // A browser may answer before watchPosition returns its id.
    if (over && watch !== null) navigator.geolocation.clearWatch(watch);
  });
}
