// src/background/serviceWorker.ts
// ------------------------------------------------------------
// SERVICE WORKER (MV3 BACKGROUND CONTEXT)
// ------------------------------------------------------------
//
// Responsibility:
// - register context menu items on extension install
// - handle context menu click events
// - forward capture data to content script via messaging
// - receive AUTO_BACKUP_SNAPSHOT messages and delegate them to
//   the ring-buffer writer, acking only after the write settles
// - answer STORAGE_CALL messages (storageServer owns the database
//   on the extension origin since v0.9) and tell every OTHER open
//   supported tab when a call changed the workspace
// - answer LEGACY_MIGRATE (the one-time move of a pre-v0.9
//   chatgpt.com workspace; see legacyMigration.ts)
// - forward keyboard shortcuts to the tab they were pressed in
//   (v0.12; see commands.ts)
// - answer OPEN_CHAT_WITH_PACK / TAKE_PENDING_PACK (v0.11: open a new
//   chat with a context pack waiting; see pendingPacks.ts)
//
// IMPORTANT:
// - NO DOM access
// - NO direct IndexedDB access: the database is reached only
//   through storageServer -> facade -> repo
// - NO UI logic
// - NO runtime state in this file (the write queue lives in
//   autoBackupWriter.ts, whose banner argues why that is safe)
//
// Data flow:
// context menu click
//   -> build CaptureSelectionMessage | CaptureLinkMessage
//   -> chrome.tabs.sendMessage -> content script
// content script auto-backup trigger
//   -> AutoBackupSnapshotMessage -> chrome.runtime.onMessage (here)
//   -> enqueueAutoBackupWrite -> chrome.storage.local
//   -> sendResponse(AutoBackupAck) back to the sender
// ------------------------------------------------------------

import { COMPARE_PAGE_PATH, COMPARE_PROMPT_KEY } from "../compare/compareKeys";
import type {
  AiwMessage,
  AutoBackupAck,
  CaptureLinkMessage,
  CaptureSelectionMessage,
} from "./messages";
import type {
  LegacyMigrateMessage,
  LegacyMigrationResult,
  StorageCallMessage,
  WorkspaceChangedMessage,
} from "./messages";
import { enqueueAutoBackupWrite } from "./autoBackupWriter";
import {
  LEGACY_MIGRATION_FLAG_KEY,
  migrateLegacyWorkspace,
  type LegacyMigrationFlag,
} from "./legacyMigration";
import { SUPPORTED_SITE_PATTERNS } from "./sites";
import { routeCommand } from "./commands";
import {
  openChatWithPack,
  takePendingPack,
  type PendingPackStore,
} from "./pendingPacks";
import { handleStorageCall, runExclusive } from "../storage/storageServer";
import { mergeWorkspace } from "../storage/facade";
import { buildBackup } from "../ui/features/backup/buildBackup";

const CONTEXT_MENU_SAVE_TO_WORKSPACE_ID = "aiw-save-to-workspace";
const CONTEXT_MENU_SAVE_LINK_TO_WORKSPACE_ID = "aiw-save-link-to-workspace";

chrome.runtime.onInstalled.addListener(() => {
  // onInstalled also fires on extension UPDATES,
  // where a bare create would collide with
  // the ids registered by the previous version.
  // Rebuild the whole menu set from scratch instead.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_SAVE_TO_WORKSPACE_ID,
      title: "Save to Workspace",
      contexts: ["selection"],
      documentUrlPatterns: SUPPORTED_SITE_PATTERNS,
    });

    chrome.contextMenus.create({
      id: CONTEXT_MENU_SAVE_LINK_TO_WORKSPACE_ID,
      title: "Save link to Workspace",
      contexts: ["link"],
      documentUrlPatterns: SUPPORTED_SITE_PATTERNS,
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === CONTEXT_MENU_SAVE_TO_WORKSPACE_ID) {
    if (!info.selectionText) return;

    const message: CaptureSelectionMessage = {
      type: "CAPTURE_SELECTION",
      selectionText: info.selectionText,
      // info.pageUrl can be undefined if Chrome doesn't have permission to read the URL
      sourceUrl: info.pageUrl ?? "",
      sourceTitle: tab.title,
    };

    // expected behavior when the extension isn't running on the target tab
    chrome.tabs.sendMessage(tab.id, message).catch(() => {});
    return;
  }

  if (info.menuItemId === CONTEXT_MENU_SAVE_LINK_TO_WORKSPACE_ID) {
    if (!info.linkUrl) return;
    if (!info.pageUrl) return;

    const message: CaptureLinkMessage = {
      type: "CAPTURE_LINK",
      linkUrl: info.linkUrl,
      sourceUrl: info.pageUrl,
      sourceTitle: tab.title,
    };

    chrome.tabs.sendMessage(tab.id, message).catch(() => {});
  }
});

// Deliberately NOT an async listener: Chrome's channel-keepalive
// contract wants the literal boolean `true`, and an async function
// returns a Promise instead. Unknown message types return undefined
// so this listener never strands a channel another listener was
// meant to answer.
chrome.runtime.onMessage.addListener(
  (message: AiwMessage, _sender, sendResponse) => {
    if (message.type !== "AUTO_BACKUP_SNAPSHOT") return;

    enqueueAutoBackupWrite(message.reason, message.backup)
      .then(() => {
        const ack: AutoBackupAck = { ok: true };
        sendResponse(ack);
      })
      .catch(() => {
        // ok: false leaves the sender's policy dirty; a later
        // trigger retries. Snapshot twice, never lose data.
        const ack: AutoBackupAck = { ok: false };
        sendResponse(ack);
      });

    // keeps the message channel open while the async write is happening.
    return true;
  },
);

// ------------------------------------------------------------
// WORKSPACE BROADCAST
//
// After a change committed by one tab, every OTHER open supported
// tab is told to reload what it shows. The sender already knows
// (its storage client announced the mutation locally). Tabs without
// our content script reject sendMessage; that is expected.
// ------------------------------------------------------------
async function broadcastWorkspaceChanged(exceptTabId?: number): Promise<void> {
  const tabs = await chrome.tabs.query({ url: SUPPORTED_SITE_PATTERNS });
  const message: WorkspaceChangedMessage = { type: "WORKSPACE_CHANGED" };
  for (const tab of tabs) {
    if (tab.id === undefined || tab.id === exceptTabId) continue;
    chrome.tabs.sendMessage(tab.id, message).catch(() => {});
  }
}

// ------------------------------------------------------------
// STORAGE RPC
// ------------------------------------------------------------
chrome.runtime.onMessage.addListener(
  (message: AiwMessage, sender, sendResponse) => {
    if (message.type !== "STORAGE_CALL") return;
    const call = message as StorageCallMessage;

    void handleStorageCall(call.op, call.args).then((response) => {
      sendResponse(response);
      if (response.ok && response.mutated) {
        void broadcastWorkspaceChanged(sender.tab?.id);
      }
    });

    return true;
  },
);

// ------------------------------------------------------------
// LEGACY MIGRATION
// ------------------------------------------------------------
chrome.runtime.onMessage.addListener(
  (message: AiwMessage, sender, sendResponse) => {
    if (message.type !== "LEGACY_MIGRATE") return;
    const { snapshot } = message as LegacyMigrateMessage;

    void runExclusive(() =>
      migrateLegacyWorkspace(snapshot, {
        readFlag: async () => {
          const result = await chrome.storage.local.get(
            LEGACY_MIGRATION_FLAG_KEY,
          );
          return result[LEGACY_MIGRATION_FLAG_KEY] as
            | LegacyMigrationFlag
            | undefined;
        },
        writeFlag: (flag) =>
          chrome.storage.local.set({ [LEGACY_MIGRATION_FLAG_KEY]: flag }),
        saveSafetySnapshot: async (backup) => {
          await enqueueAutoBackupWrite("pre-migration", backup);
        },
        buildBackup: (legacy) => buildBackup(legacy, new Date().toISOString()),
        merge: mergeWorkspace,
        now: Date.now,
      }),
    ).then((result: LegacyMigrationResult) => {
      sendResponse(result);
      if (
        result.status === "migrated" &&
        result.projectsAdded + result.itemsAdded > 0
      ) {
        void broadcastWorkspaceChanged(sender.tab?.id);
      }
    });

    return true;
  },
);

// ------------------------------------------------------------
// "NEW CHAT WITH THIS PROJECT" (v0.11; rules in pendingPacks.ts)
// chrome.storage.session: memory only, cleared when the browser
// closes, and not readable by content scripts.
// ------------------------------------------------------------
const sessionStore: PendingPackStore = {
  get: async (key) => (await chrome.storage.session.get(key))[key] as never,
  set: (key, value) => chrome.storage.session.set({ [key]: value }),
  remove: (key) => chrome.storage.session.remove(key),
};

chrome.runtime.onMessage.addListener(
  (message: AiwMessage, sender, sendResponse) => {
    if (message.type === "OPEN_CHAT_WITH_PACK") {
      void openChatWithPack(message.site, message.text, {
        store: sessionStore,
        openTab: async (url) =>
          (await chrome.tabs.create({ url, active: true, openerTabId: sender.tab?.id })).id,
        now: Date.now,
      })
        .catch((error: unknown) => ({
          ok: false as const,
          error: error instanceof Error ? error.message : String(error),
        }))
        .then(sendResponse);
      return true;
    }
    if (message.type === "OPEN_COMPARE") {
      // v0.14 (D23): the Compare tab opens next to the tab that asked,
      // with its prompt handed over through session storage (never in
      // the URL). Nothing is sent here: the user asks from that tab.
      void chrome.storage.session
        .set({
          [COMPARE_PROMPT_KEY]: {
            prompt: message.prompt,
            devAutostart: __AIW_DEV__ && message.devAutostart === true,
            devSites: __AIW_DEV__ ? message.devSites : undefined,
          },
        })
        .then(() =>
          chrome.tabs.create({
            url: chrome.runtime.getURL(COMPARE_PAGE_PATH),
            active: true,
            openerTabId: sender.tab?.id,
            index: sender.tab ? sender.tab.index + 1 : undefined,
          }),
        )
        .catch(() => undefined);
      return undefined;
    }
    if (message.type === "TAKE_PENDING_PACK") {
      void takePendingPack(sender.tab?.id, { store: sessionStore, now: Date.now })
        .catch(() => null)
        .then(sendResponse);
      return true;
    }
    return undefined;
  },
);

// ------------------------------------------------------------
// DEV-ONLY RELOAD (B0 test bench; content/devReload.ts)
// ------------------------------------------------------------
// Release builds define __AIW_DEV__ as false, so this is compiled out.
if (__AIW_DEV__) {
  chrome.runtime.onMessage.addListener((message: AiwMessage) => {
    if (message.type === "DEV_RELOAD") chrome.runtime.reload();
    return undefined;
  });
}

// ------------------------------------------------------------
// KEYBOARD SHORTCUTS (v0.12; rules in commands.ts)
// ------------------------------------------------------------
chrome.commands.onCommand.addListener((command, tab) => {
  void routeCommand(command, tab?.id, {
    activeTabId: async () =>
      (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id,
    sendToTab: (tabId, message) => chrome.tabs.sendMessage(tabId, message),
  });
});
