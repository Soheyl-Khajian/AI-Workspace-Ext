// src/models/site.ts
// The chat sites the extension understands. Shared vocabulary: item
// provenance (ItemMeta.site), site adapters, and UI labels.

export const SITE_IDS = ["chatgpt", "claude", "gemini"] as const;
export type SiteId = (typeof SITE_IDS)[number];

export const SITE_LABELS: Record<SiteId, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
};
