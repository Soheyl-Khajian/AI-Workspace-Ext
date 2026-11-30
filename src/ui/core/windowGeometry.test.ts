// src/ui/core/windowGeometry.test.ts

import { describe, expect, it } from "vitest";
import {
  MIN_H,
  MIN_W,
  clampGeometry,
  defaultGeometry,
  isGeometry,
  resizeGeometry,
} from "./windowGeometry";

const vp = { width: 1400, height: 900 };

describe("defaultGeometry", () => {
  it("opens at the top right, 560×680", () => {
    expect(defaultGeometry(vp)).toEqual({ x: 816, y: 24, w: 560, h: 680 });
  });

  it("fits small screens", () => {
    const g = defaultGeometry({ width: 500, height: 600 });
    expect(g.w).toBeLessThanOrEqual(500);
    expect(g.x).toBeGreaterThanOrEqual(0);
  });
});

describe("clampGeometry", () => {
  it("enforces the minimum size", () => {
    const g = clampGeometry({ x: 100, y: 100, w: 50, h: 50 }, vp);
    expect([g.w, g.h]).toEqual([MIN_W, MIN_H]);
  });

  it("never gets bigger than the screen", () => {
    const g = clampGeometry({ x: 0, y: 0, w: 5000, h: 5000 }, vp);
    expect(g.w).toBeLessThanOrEqual(vp.width);
    expect(g.h).toBeLessThanOrEqual(vp.height);
  });

  it("keeps the header reachable after being dragged off screen", () => {
    const off = clampGeometry({ x: 3000, y: 3000, w: 500, h: 500 }, vp);
    expect(off.x).toBeLessThanOrEqual(vp.width - 120);
    expect(off.y).toBeLessThanOrEqual(vp.height - 48);
    const left = clampGeometry({ x: -3000, y: -50, w: 500, h: 500 }, vp);
    expect(left.x + left.w).toBeGreaterThanOrEqual(120);
    expect(left.y).toBe(0);
  });

  it("refits a remembered geometry to a smaller window", () => {
    const g = clampGeometry({ x: 1200, y: 50, w: 900, h: 800 }, { width: 800, height: 600 });
    expect(g.w).toBeLessThanOrEqual(800);
    expect(g.x).toBeLessThanOrEqual(800 - 120);
  });
});

describe("resizeGeometry", () => {
  const start = { x: 500, y: 100, w: 500, h: 500 };

  it("drags the right and bottom edges", () => {
    expect(resizeGeometry(start, "se", 40, 60)).toEqual({ x: 500, y: 100, w: 540, h: 560 });
  });

  it("drags the left edge, keeping the right edge in place", () => {
    expect(resizeGeometry(start, "w", -100, 0)).toEqual({ x: 400, y: 100, w: 600, h: 500 });
  });

  it("stops the left edge at the minimum width", () => {
    const g = resizeGeometry(start, "w", 400, 0);
    expect(g.w).toBe(MIN_W);
    expect(g.x + g.w).toBe(start.x + start.w);
  });
});

describe("isGeometry", () => {
  it("accepts only four finite numbers", () => {
    expect(isGeometry({ x: 1, y: 2, w: 3, h: 4 })).toBe(true);
    expect(isGeometry({ x: 1, y: 2, w: 3 })).toBe(false);
    expect(isGeometry({ x: "1", y: 2, w: 3, h: 4 })).toBe(false);
    expect(isGeometry(null)).toBe(false);
  });
});
