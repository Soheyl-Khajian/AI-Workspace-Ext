// src/background/sites.ts
// ------------------------------------------------------------
// SUPPORTED SITES
// ------------------------------------------------------------
//
// The chat sites the extension runs on, as Chrome match patterns.
// Used by the service worker for context-menu scoping and for
// broadcasting workspace changes to open tabs.
//
// manifest.json is static JSON and cannot import this, so it repeats
// the same list in host_permissions, content_scripts.matches and
// web_accessible_resources.matches. sites.test.ts fails if the two
// ever drift.
// ------------------------------------------------------------

export const SUPPORTED_SITE_PATTERNS = [
  "https://chatgpt.com/*",
  "https://claude.ai/*",
  "https://gemini.google.com/*",
];

/** The only origin that can hold a pre-v0.9 workspace. */
export const LEGACY_WORKSPACE_HOSTNAME = "chatgpt.com";
