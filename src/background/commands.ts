// src/background/commands.ts
// ------------------------------------------------------------
// KEYBOARD SHORTCUTS (SERVICE-WORKER SIDE, v0.12)
// ------------------------------------------------------------
//
// Chrome delivers extension shortcuts (manifest "commands") to the
// service worker. Every one of ours acts on the page, so the worker
// only forwards it to the tab it was pressed in (or the active tab),
// as a RUN_COMMAND message. The tab does exactly what the matching
// button does.
//
// IMPORTANT:
// - unknown command names are ignored, never forwarded
// - tabs without our content script reject the message; that's
//   expected (e.g. a shortcut pressed on an unsupported site)
// ------------------------------------------------------------

import type { RunCommandMessage, ShortcutCommand } from "./messages";

export const SHORTCUT_COMMANDS: readonly ShortcutCommand[] = [
  "toggle-orb",
  "save-selection",
  "insert-pack",
  "ask-all",
];

export function isShortcutCommand(name: string): name is ShortcutCommand {
  return (SHORTCUT_COMMANDS as readonly string[]).includes(name);
}

export async function routeCommand(
  command: string,
  tabId: number | undefined,
  deps: {
    activeTabId: () => Promise<number | undefined>;
    sendToTab: (tabId: number, message: RunCommandMessage) => Promise<unknown>;
  },
): Promise<void> {
  if (!isShortcutCommand(command)) return;
  const target = tabId ?? (await deps.activeTabId());
  if (target === undefined) return;
  await deps.sendToTab(target, { type: "RUN_COMMAND", command }).catch(() => {});
}
