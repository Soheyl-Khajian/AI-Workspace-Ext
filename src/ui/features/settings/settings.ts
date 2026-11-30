// src/ui/features/settings/settings.ts
// ------------------------------------------------------------
// SETTINGS MODEL (v0.13)
// ------------------------------------------------------------
//
// Responsibility:
// - what the extension's settings are, their defaults, and reading a
//   stored value safely (anything unknown or malformed falls back to
//   the default, field by field)
//
// IMPORTANT:
// - pure: storage (chrome.storage.local "aiw_settings") and applying
//   them to the page belong to the composition root
// - add a field here with a default, and parseSettings keeps old
//   stored values working
// ------------------------------------------------------------

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export type Settings = {
  /** "system" follows the OS light/dark setting. */
  theme: Theme;
};

export const DEFAULT_SETTINGS: Settings = { theme: "system" };

export function parseSettings(value: unknown): Settings {
  const stored = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const theme = THEMES.includes(stored.theme as Theme) ? (stored.theme as Theme) : DEFAULT_SETTINGS.theme;
  return { theme };
}
