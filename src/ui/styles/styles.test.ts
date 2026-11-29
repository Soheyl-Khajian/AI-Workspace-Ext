// src/ui/styles/styles.test.ts
// ------------------------------------------------------------
// STYLE PERFORMANCE GUARDS (v0.10.2)
// ------------------------------------------------------------
// Our UI floats over pages that change constantly (streaming text,
// scrolling). With software compositing (VMs, older laptops, GPUs
// Chrome blocklists) a live backdrop blur made the whole extension
// sluggish, measured on the owner's VM. These guards keep the
// expensive patterns from creeping back in.
// ------------------------------------------------------------

import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

// Read straight from disk: Vitest's CSS pipeline hands CSS imports
// (even ?raw) to tests as empty strings, which would make every guard
// below pass vacuously.
const dir = new URL("./", import.meta.url);
const sheets = Object.fromEntries(
  readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith(".css"))
    .map((file) => [file, readFileSync(new URL(file, dir), "utf8")]),
);

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("floating UI styles", () => {
  it("are found and read", () => {
    expect(Object.keys(sheets).length).toBeGreaterThan(10);
    expect(Object.values(sheets).every((css) => css.length > 0)).toBe(true);
  });

  it.each(Object.entries(sheets))("%s uses no backdrop-filter", (_file, css) => {
    expect(withoutComments(css)).not.toMatch(/backdrop-filter\s*:/);
  });

  it.each(Object.entries(sheets))("%s animates no large blur shadows", (_file, css) => {
    // Shadow blur radii above 28px are what we removed; keep them small.
    const radii = [...withoutComments(css).matchAll(/\b\d+px\s+(\d+)px\s+(?:\d+px\s+)?rgba/g)].map(
      (m) => Number(m[1]),
    );
    expect(radii.filter((r) => r > 28)).toEqual([]);
  });
});
