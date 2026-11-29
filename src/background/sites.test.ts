// src/background/sites.test.ts
// manifest.json cannot import SUPPORTED_SITE_PATTERNS, so it repeats
// the list. This test fails the moment the two drift apart.

import { describe, expect, it } from "vitest";
import manifestText from "../../manifest.json?raw";
import { SUPPORTED_SITE_PATTERNS } from "./sites";

const manifest = JSON.parse(manifestText);

describe("supported sites", () => {
  it("manifest host_permissions match SUPPORTED_SITE_PATTERNS", () => {
    expect(manifest.host_permissions).toEqual(SUPPORTED_SITE_PATTERNS);
  });

  it("every content script runs on exactly the supported sites", () => {
    for (const script of manifest.content_scripts) {
      expect(script.matches).toEqual(SUPPORTED_SITE_PATTERNS);
    }
  });

  it("web-accessible UI assets are exposed to exactly the supported sites", () => {
    for (const entry of manifest.web_accessible_resources) {
      expect(entry.matches).toEqual(SUPPORTED_SITE_PATTERNS);
    }
  });
});
