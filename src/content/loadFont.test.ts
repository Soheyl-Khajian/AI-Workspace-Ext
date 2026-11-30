// src/content/loadFont.test.ts

import { afterEach, describe, expect, it, vi } from "vitest";
import { type FontRegistry, UI_FONT_FAMILY, UI_FONT_PATH, loadUiFont } from "./loadFont";
import manifestRaw from "../../manifest.json?raw";

class FakeFontFace {
  constructor(
    public family: string,
    public source: string,
    public descriptors: FontFaceDescriptors,
  ) {}
  load = vi.fn(() => Promise.resolve(this));
}

function fakeFonts() {
  const faces: FakeFontFace[] = [];
  return {
    faces,
    set: {
      add: (face: FakeFontFace) => faces.push(face),
      forEach: (callback: (face: FakeFontFace) => void) => faces.forEach(callback),
    } as unknown as FontRegistry,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("loadUiFont", () => {
  it("registers our own family once, even across re-mounts", () => {
    vi.stubGlobal("FontFace", FakeFontFace);
    const fonts = fakeFonts();
    loadUiFont(fonts.set, "chrome-extension://x/font.woff2");
    loadUiFont(fonts.set, "chrome-extension://x/font.woff2");
    expect(fonts.faces).toHaveLength(1);
    expect(fonts.faces[0].family).toBe(UI_FONT_FAMILY);
    expect(fonts.faces[0].source).toContain("chrome-extension://x/font.woff2");
    expect(fonts.faces[0].load).toHaveBeenCalledOnce();
  });

  it("is reachable from the sites (web_accessible_resources)", () => {
    const manifest = JSON.parse(manifestRaw);
    const resources = manifest.web_accessible_resources.flatMap(
      (entry: { resources: string[] }) => entry.resources,
    );
    expect(resources).toContain(UI_FONT_PATH);
  });
});
