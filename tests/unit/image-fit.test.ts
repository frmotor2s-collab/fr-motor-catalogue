import { describe, expect, it } from "vitest";
import { analyseForFit, contentBox, detectBackground, planFit, RATIO } from "@/lib/image-fit";

type Rgba = [number, number, number, number];

function image(w: number, h: number, bg: Rgba) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) d.set(bg, i * 4);
  const rect = (x: number, y: number, rw: number, rh: number, c: Rgba) => {
    for (let yy = y; yy < y + rh; yy++)
      for (let xx = x; xx < x + rw; xx++) d.set(c, (yy * w + xx) * 4);
  };
  return { d, rect };
}

const RED: Rgba = [200, 20, 20, 255];
const WHITE: Rgba = [255, 255, 255, 255];

describe("auto-fit gambar motosikal", () => {
  it("latar putih + objek kecil di tengah → kanvas 4:3, objek di tengah, tidak dipotong", () => {
    const { d, rect } = image(400, 400, WHITE);
    rect(150, 170, 100, 60, RED);
    const plan = analyseForFit(d, 400, 400)!;
    expect(plan).not.toBeNull();
    expect(plan.src).toEqual({ x: 150, y: 170, w: 100, h: 60 });
    expect(plan.outW / plan.outH).toBeCloseTo(RATIO, 2);
    // whole object fits inside the output canvas
    expect(plan.dst.x).toBeGreaterThanOrEqual(0);
    expect(plan.dst.y).toBeGreaterThanOrEqual(0);
    expect(plan.dst.x + plan.dst.w).toBeLessThanOrEqual(plan.outW);
    expect(plan.dst.y + plan.dst.h).toBeLessThanOrEqual(plan.outH);
    // centred
    expect(Math.abs(plan.dst.x * 2 + plan.dst.w - plan.outW)).toBeLessThanOrEqual(1);
    expect(Math.abs(plan.dst.y * 2 + plan.dst.h - plan.outH)).toBeLessThanOrEqual(1);
    expect(plan.fill).toBe("rgb(255, 255, 255)");
  });

  it("objek tinggi (potret) tetap muat sepenuhnya dalam 4:3", () => {
    const { d, rect } = image(300, 600, WHITE);
    rect(100, 50, 100, 500, RED);
    const plan = analyseForFit(d, 300, 600)!;
    expect(plan.outW / plan.outH).toBeCloseTo(RATIO, 2);
    expect(plan.dst.h).toBeLessThanOrEqual(plan.outH);
    expect(plan.dst.w / plan.dst.h).toBeCloseTo(100 / 500, 1);
  });

  it("objek menyentuh tepi gambar tidak dipotong", () => {
    const { d, rect } = image(400, 300, WHITE);
    rect(0, 100, 400, 100, RED); // spans full width, corners still white
    const plan = analyseForFit(d, 400, 300)!;
    expect(plan.src).toEqual({ x: 0, y: 100, w: 400, h: 100 });
    expect(plan.dst.w).toBeLessThanOrEqual(plan.outW);
  });

  it("gambar berlatar pemandangan (bucu berbeza) tidak diubah", () => {
    const { d, rect } = image(400, 300, WHITE);
    rect(0, 0, 40, 40, [30, 90, 30, 255]); // one corner is grass
    expect(detectBackground(d, 400, 300)).toBeNull();
    expect(analyseForFit(d, 400, 300)).toBeNull();
  });

  it("latar telus → isian putih", () => {
    const { d, rect } = image(200, 200, [0, 0, 0, 0]);
    rect(50, 50, 100, 80, RED);
    const plan = analyseForFit(d, 200, 200)!;
    expect(plan.fill).toBe("rgb(255, 255, 255)");
  });

  it("latar kelabu kekal kelabu; hingar JPEG kecil diterima", () => {
    const { d, rect } = image(200, 200, [230, 230, 230, 255]);
    d.set([236, 226, 233, 255], 0); // slight noise in a corner
    rect(40, 60, 120, 70, RED);
    const plan = analyseForFit(d, 200, 200)!;
    expect(plan.fill).toMatch(/^rgb\(23\d, 23\d, 23\d\)$/);
  });

  it("gambar kosong atau objek terlalu kecil → tiada perubahan", () => {
    const { d, rect } = image(400, 400, WHITE);
    expect(contentBox(d, 400, 400, WHITE)).toBeNull();
    expect(analyseForFit(d, 400, 400)).toBeNull();
    rect(200, 200, 5, 5, RED);
    expect(analyseForFit(d, 400, 400)).toBeNull();
  });

  it("lebar output dihadkan dan tidak dibesarkan", () => {
    const big = planFit({ x: 0, y: 0, w: 3000, h: 1500 }, WHITE, 1600);
    expect(big.outW).toBe(1600);
    expect(big.outH).toBe(1200);
    const small = planFit({ x: 0, y: 0, w: 200, h: 100 }, WHITE, 1600);
    expect(small.outW).toBeLessThan(300);
    expect(small.dst.w).toBe(200);
  });
});
