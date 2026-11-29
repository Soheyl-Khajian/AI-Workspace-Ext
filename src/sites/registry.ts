// src/sites/registry.ts
// Picks the adapter for the current page by hostname. A hostname
// without an adapter gets null: the orb still works, but per-message
// saving and inserting into the prompt box are unavailable.

import type { SiteAdapter, SiteConfig } from "./types";
import { createAdapter } from "./createAdapter";
import { chatgptConfig } from "./chatgpt/selectors";
import { claudeConfig } from "./claude/selectors";
import { geminiConfig } from "./gemini/selectors";

const CONFIGS_BY_HOSTNAME: Record<string, SiteConfig> = {
  "chatgpt.com": chatgptConfig,
  "claude.ai": claudeConfig,
  "gemini.google.com": geminiConfig,
};

export function adapterForPage(doc: Document = document): SiteAdapter | null {
  const config = CONFIGS_BY_HOSTNAME[doc.location?.hostname ?? ""];
  return config ? createAdapter(config, doc) : null;
}
