/**
 * Swipe gesture rules (pure, unit-tested). Shared by the image carousels and
 * the model-to-model navigation so both feel the same.
 *
 * A gesture is classified once the finger has moved LOCK_PX:
 *  - mostly vertical  → it is a scroll: the browser handles it, we ignore it;
 *  - mostly horizontal → it is a swipe candidate: we follow the finger.
 * On release a candidate only counts when it is long enough, or a quick flick.
 */
export const LOCK_PX = 10
/** Horizontal must beat vertical by this factor to count as a swipe. */
export const H_RATIO = 1.2
/** Minimum travel for a slow, deliberate swipe. */
export const MIN_PX = 60
/** A quick flick needs less travel… */
export const FLICK_PX = 30
/** …but at least this speed (px per ms). */
export const FLICK_SPEED = 0.4

export type Axis = "x" | "y" | null

/** null until the finger has moved far enough to tell. */
export function lockAxis(dx: number, dy: number): Axis {
  if (Math.hypot(dx, dy) < LOCK_PX) return null
  return Math.abs(dx) > Math.abs(dy) * H_RATIO ? "x" : "y"
}

/**
 * +1 = swiped LEFT (show the NEXT item), -1 = swiped RIGHT (PREVIOUS),
 * 0 = too short / too slow / not horizontal enough: do nothing.
 */
export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  const ax = Math.abs(dx)
  if (ax <= Math.abs(dy) * H_RATIO) return 0
  const flick = ax >= FLICK_PX && ax / Math.max(ms, 1) >= FLICK_SPEED
  if (ax < MIN_PX && !flick) return 0
  return dx < 0 ? 1 : -1
}

/** Rubber-band drag past the first/last item (moves a third as far, capped). */
export function resist(dx: number, max = 80): number {
  const r = dx / 3
  return Math.max(-max, Math.min(max, r))
}

/** Index after a swipe, clamped: never wraps from last to first or first to last. */
export function stepIndex(index: number, dir: -1 | 0 | 1, count: number): number {
  return Math.max(0, Math.min(count - 1, index + dir))
}
