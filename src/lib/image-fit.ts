/**
 * "Auto fit" for motorcycle photos (pure functions, no DOM, unit-tested).
 *
 * 1. Detect a PLAIN background from the four corners (studio/brochure photos:
 *    white, grey or transparent). Photos with a real scene behind the
 *    motorcycle are left untouched: nothing is ever cropped from them.
 * 2. Trim that background so only the motorcycle (+ a small margin) remains.
 * 3. Centre it on a 4:3 canvas filled with the background colour, matching
 *    the 4:3 frame used by the catalogue cards and gallery.
 * The motorcycle itself is never cut: the content box always contains every
 * pixel that differs from the background.
 */

export type Rgba = [number, number, number, number];
export type Box = { x: number; y: number; w: number; h: number };

/** Two colours count as "the same background" within this per-channel distance. */
export const BG_TOLERANCE = 28;
/** Margin kept around the motorcycle, as a fraction of its larger side. */
export const MARGIN = 0.06;
/** Output aspect ratio (width / height) of the catalogue frame. */
export const RATIO = 4 / 3;

const px = (d: Uint8ClampedArray, w: number, x: number, y: number): Rgba => {
  const i = (y * w + x) * 4;
  return [d[i], d[i + 1], d[i + 2], d[i + 3]];
};

function sameColour(a: Rgba, b: Rgba, tol = BG_TOLERANCE): boolean {
  // Fully (almost) transparent pixels are all "the same" whatever their RGB.
  if (a[3] < 16 && b[3] < 16) return true;
  return (
    Math.abs(a[0] - b[0]) <= tol &&
    Math.abs(a[1] - b[1]) <= tol &&
    Math.abs(a[2] - b[2]) <= tol &&
    Math.abs(a[3] - b[3]) <= tol
  );
}

/**
 * The plain background colour, or null when the corners disagree (a real
 * photo scene). Samples a small patch at each corner.
 */
export function detectBackground(d: Uint8ClampedArray, w: number, h: number): Rgba | null {
  if (w < 8 || h < 8) return null;
  const s = Math.max(2, Math.min(12, Math.floor(Math.min(w, h) / 20)));
  const samples: Rgba[] = [];
  for (const [cx, cy] of [
    [0, 0],
    [w - s, 0],
    [0, h - s],
    [w - s, h - s],
  ]) {
    for (let y = cy; y < cy + s; y++)
      for (let x = cx; x < cx + s; x++) samples.push(px(d, w, x, y));
  }
  const ref = samples[0];
  // Allow a little noise (JPEG artefacts): 95% of corner pixels must match.
  const matching = samples.filter((p) => sameColour(p, ref)).length;
  if (matching / samples.length < 0.95) return null;
  const avg = [0, 1, 2, 3].map((c) =>
    Math.round(samples.reduce((t, p) => t + p[c], 0) / samples.length),
  ) as Rgba;
  return avg;
}

/** Smallest box containing every pixel that is NOT background, or null if the image is all background. */
export function contentBox(d: Uint8ClampedArray, w: number, h: number, bg: Rgba): Box | null {
  let minX = w,
    minY = h,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!sameColour(px(d, w, x, y), bg)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export type FitPlan = {
  /** Region of the source image to copy (the motorcycle + margin, clamped to the image). */
  src: Box;
  /** Output canvas size (4:3). */
  outW: number;
  outH: number;
  /** Where the copied region goes on the output canvas (same scale both ways). */
  dst: Box;
  /** Canvas fill colour (opaque). */
  fill: string;
};

/**
 * Plan for a 4:3 output with the content centred. `maxW` caps the output
 * width (the output is never upscaled beyond the source pixels).
 */
export function planFit(box: Box, bg: Rgba, maxW = 1600): FitPlan {
  const m = Math.round(Math.max(box.w, box.h) * MARGIN);
  const cw = box.w + 2 * m;
  const ch = box.h + 2 * m;
  // 4:3 canvas (in source pixels) that contains the content + margin.
  let canvasW = Math.max(cw, Math.ceil(ch * RATIO));
  let canvasH = Math.round(canvasW / RATIO);
  if (canvasH < ch) {
    canvasH = ch;
    canvasW = Math.ceil(ch * RATIO);
  }
  const scale = Math.min(1, maxW / canvasW);
  const outW = Math.max(1, Math.round(canvasW * scale));
  const outH = Math.max(1, Math.round(outW / RATIO));
  const dw = Math.round(box.w * scale);
  const dh = Math.round(box.h * scale);
  // Transparent backgrounds become white (WebP output, consistent cards).
  const opaque = bg[3] < 16 ? [255, 255, 255] : [bg[0], bg[1], bg[2]];
  return {
    src: box,
    outW,
    outH,
    dst: { x: Math.round((outW - dw) / 2), y: Math.round((outH - dh) / 2), w: dw, h: dh },
    fill: `rgb(${opaque[0]}, ${opaque[1]}, ${opaque[2]})`,
  };
}

/** Full analysis: a plan when the photo has a plain background, otherwise null (leave as is). */
export function analyseForFit(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  maxW = 1600,
): FitPlan | null {
  const bg = detectBackground(d, w, h);
  if (!bg) return null;
  const box = contentBox(d, w, h, bg);
  if (!box) return null;
  // Ignore specks: the "motorcycle" must be a meaningful part of the image.
  if (box.w < w * 0.1 || box.h < h * 0.1) return null;
  return planFit(box, bg, maxW);
}
