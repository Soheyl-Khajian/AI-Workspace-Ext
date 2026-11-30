// src/ui/core/windowGeometry.ts
// ------------------------------------------------------------
// WINDOW GEOMETRY (v0.13)
// ------------------------------------------------------------
//
// Responsibility:
// - where the workspace window sits and how big it is: the user
//   moves it (drag the header) and resizes it (edges, corner); the
//   result is remembered PER SITE by the composition root
// - keep it usable whatever the viewport does: never smaller than a
//   minimum, never larger than the screen, the header always
//   reachable (so it can be dragged back)
//
// IMPORTANT:
// - the rules are pure functions (tested); module state holds only
//   the current geometry, like the other runtime state modules
// - while the user drags, the shell moves the element directly and
//   commits here once on release: no React render per mouse move
// ------------------------------------------------------------

export type Geometry = { x: number; y: number; w: number; h: number };
export type Viewport = { width: number; height: number };

export const MIN_W = 360;
export const MIN_H = 320;
const EDGE = 16; // breathing room from the viewport's edges
const KEEP_VISIBLE = 120; // px of header that must stay on screen
const HEADER_H = 48;

/** Where the window opens before the user has moved it: top right. */
export function defaultGeometry(vp: Viewport): Geometry {
  const w = Math.min(560, vp.width - EDGE * 2);
  const h = Math.min(680, vp.height - 112);
  return clampGeometry({ x: vp.width - w - 24, y: 24, w, h }, vp);
}

/** The same geometry, made to fit this viewport. */
export function clampGeometry(g: Geometry, vp: Viewport): Geometry {
  const maxW = Math.max(MIN_W, vp.width - EDGE);
  const maxH = Math.max(MIN_H, vp.height - EDGE);
  const w = Math.round(Math.min(Math.max(g.w, MIN_W), maxW));
  const h = Math.round(Math.min(Math.max(g.h, MIN_H), maxH));
  const x = Math.round(Math.min(Math.max(g.x, KEEP_VISIBLE - w), vp.width - KEEP_VISIBLE));
  const y = Math.round(Math.min(Math.max(g.y, 0), vp.height - HEADER_H));
  return { x, y, w, h };
}

export type Edge = "e" | "w" | "s" | "se" | "sw";

/** The geometry after dragging `edge` by (dx, dy) from `start`. */
export function resizeGeometry(start: Geometry, edge: Edge, dx: number, dy: number): Geometry {
  let { x, w, h } = start;
  if (edge.includes("e")) w = start.w + dx;
  if (edge.includes("w")) {
    w = start.w - dx;
    // Grow left, but never below the minimum (the right edge stays put).
    if (w < MIN_W) w = MIN_W;
    x = start.x + (start.w - w);
  }
  if (edge.includes("s")) h = start.h + dy;
  return { x, y: start.y, w, h };
}

export function isGeometry(value: unknown): value is Geometry {
  if (typeof value !== "object" || value === null) return false;
  const g = value as Record<string, unknown>;
  return ["x", "y", "w", "h"].every((k) => typeof g[k] === "number" && Number.isFinite(g[k]));
}

// ------------------------------------------------------------
// MODULE STATE
// ------------------------------------------------------------

let current: Geometry | null = null;

function viewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight };
}

/** The window's geometry now, fitted to the current viewport. */
export function getGeometry(): Geometry {
  return clampGeometry(current ?? defaultGeometry(viewport()), viewport());
}

export function setGeometry(g: Geometry): void {
  current = clampGeometry(g, viewport());
}

export function resetGeometry(): void {
  current = null;
}

/** Test seam. */
export function resetGeometryState(): void {
  current = null;
}
