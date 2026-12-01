import { describe, expect, it } from "vitest";
import { toastPlacement, type Rect } from "./showToast";

// A 1280×673 viewport, like the smoke test's. The toast's default box:
// above the orb, right-aligned (CSS).
const viewport = { width: 1280, height: 673 };
const toast: Rect = { left: 1063, top: 555, right: 1256, bottom: 595 };

describe("toastPlacement", () => {
  it("keeps the default spot without a window", () => {
    expect(toastPlacement(toast, null, viewport)).toBeNull();
  });

  it("keeps the default spot when the window is elsewhere", () => {
    const win: Rect = { left: 40, top: 40, right: 600, bottom: 500 };
    expect(toastPlacement(toast, win, viewport)).toBeNull();
  });

  it("moves left of a window it would cover, at the same height", () => {
    // The default window: top right, its bottom edge just above the orb.
    const win: Rect = { left: 697, top: 25, right: 1255, bottom: 585 };
    expect(toastPlacement(toast, win, viewport)).toEqual({
      right: 1280 - 697 + 8,
      bottom: 673 - 595,
    });
  });

  it("goes above the window when there is no room on its left", () => {
    const win: Rect = { left: 100, top: 300, right: 1255, bottom: 600 };
    expect(toastPlacement(toast, win, viewport)).toEqual({
      right: 1280 - 1256,
      bottom: 673 - 300 + 8,
    });
  });

  it("goes below the window when there is no room left or above", () => {
    const win: Rect = { left: 100, top: 20, right: 1255, bottom: 620 };
    // Not enough room below either (620 + 8 + 40 > 673 - 16)…
    expect(toastPlacement(toast, win, viewport)).toBeNull();
    // …but with a shorter window there is.
    const shorter: Rect = { ...win, bottom: 560 };
    expect(toastPlacement(toast, shorter, viewport)).toEqual({
      right: 1280 - 1256,
      bottom: 673 - 560 - 8 - 40,
    });
  });
});
