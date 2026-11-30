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

  // v0.13 Settings: the light tokens appear twice (chosen Light, and
  // System while the OS is light). The two copies must not drift.
  it("declares the same light theme for 'Light' and for 'System' in light mode", () => {
    const root = withoutComments(sheets["root.css"]);
    const decls = (selector: string) => {
      const start = root.indexOf(selector);
      expect(start).toBeGreaterThan(-1);
      const body = root.slice(root.indexOf("{", start) + 1, root.indexOf("}", start));
      return body
        .split(";")
        .map((line) => line.trim())
        .filter(Boolean);
    };
    const chosen = decls('#aiw-floating-root[data-theme="light"] {');
    const system = decls(':not([data-theme="dark"]):not([data-theme="light"]) {');
    expect(chosen.length).toBeGreaterThan(20);
    expect(system).toEqual(chosen);
  });
});
