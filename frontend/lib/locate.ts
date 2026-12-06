/** Ask the browser for the witness's position (GPS when available) and keep its accuracy. */

export type LocateState = "idle" | "locating" | "denied" | "unavailable";

export interface Located {
  coords: [number, number];
  /** Radius in metres the browser is ~68% confident about. */
  coordsAccuracy: number | null;
  /** When it was taken (ms since epoch) — an old position isn't reused for a new report. */
  coordsAt: number;
}

/** A position this old (or older) is not reused for a new report. */
export const FRESH_MS = 5 * 60_000;

export const isFresh = (at: number | null | undefined) => at != null && Date.now() - at < FRESH_MS;

export type LocationWatchError = "permission-denied" | "position-unavailable" | "timeout";
export type LocationWatchState = "watching" | "unsupported";

/**
 * Start a browser location watch only after an explicit user action and after the
 * caller has confirmed an authorized active assignment. This helper does not send
 * or persist samples; callers own authorization, transport, retention and display.
 */
export function watchLocation(
  onLocated: (sample: Located) => void,
  onError?: (error: LocationWatchError) => void,
  onState?: (state: LocationWatchState) => void,
): () => void {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    onState?.("unsupported");
    return () => undefined;
  }

  onState?.("watching");
  const watchId = navigator.geolocation.watchPosition(
    (position) => {
      onLocated({
        coords: [position.coords.latitude, position.coords.longitude],
        coordsAccuracy: Number.isFinite(position.coords.accuracy) ? Math.round(position.coords.accuracy) : null,
        coordsAt: position.timestamp || Date.now(),
      });
    },
    (error) => {
      const kind: LocationWatchError =
        error.code === error.PERMISSION_DENIED
          ? "permission-denied"
          : error.code === error.TIMEOUT
            ? "timeout"
            : "position-unavailable";
      onError?.(kind);
    },
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
  );

  return () => navigator.geolocation.clearWatch(watchId);
}

export function locateNow(onLocated: (l: Located) => void, onState?: (s: LocateState) => void) {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return onState?.("unavailable");
  onState?.("locating");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      onLocated({
        coords: [pos.coords.latitude, pos.coords.longitude],
        coordsAccuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
        coordsAt: Date.now(),
      });
      onState?.("idle");
    },
    (err) => onState?.(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60_000 },
  );
}
