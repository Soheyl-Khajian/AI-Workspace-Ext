// src/content/bootstrap.ts
//
// Content-script bootstrap / startup orchestration (thin entrypoint)
// ------------------------------------------------------------
// Responsibilities:
//   1. Inject floating UI assets into the host page (delegated to
//      injectFloatingUi.ts)
//   2. Hand control to the floating UI controller
//   3. Register the cross-context message listener
//   4. Run the one-time pre-v0.9 workspace migration (chatgpt.com only)
//   5. Optionally seed development data
//
// IMPORTANT ARCHITECTURAL RULE:
//   This file MUST NOT contain UI state, rendering logic, or asset-injection
//   DOM work. Injection lives in injectFloatingUi.ts; UI logic lives in ui/.
//   This is the SINGLE content-script entrypoint (see manifest + build.mjs).

import { createProject, createItem } from "../storage/index";
import type { AiwMessage } from "../background/messages";
import {
  handleCaptureLink,
  handleCaptureSelection,
} from "../capture/captureHandler";
import { injectFloatingAssets } from "./injectFloatingUi";
import { runLegacyMigration } from "./runLegacyMigration";
import { receivePendingPack } from "./receivePendingPack";
import { adapterForPage } from "../sites/registry";
import { SHORTCUT_EVENT, WORKSPACE_CHANGED_EVENT } from "../ui/core/workspaceEvents";
import { showToast } from "../ui/shared/showToast";
import { startFloatingUi } from "../ui/core/mountManager";
import { installDevReload } from "./devReload";
import { initCompareJobs } from "./compareJob";
import { installDevCompareHook } from "./devCompareHook";

// Dev-only: auto-seed sample data on first run. OFF by default.
// ------------------------------------------------------------
// This is a development convenience, NOT a product feature. It stays off
// during normal use because the seed flag (chrome.storage.local, wiped on
// uninstall) and the seeded data (page-origin IndexedDB, NOT wiped on
// uninstall) have different lifetimes — so re-enabling against an existing
// DB creates duplicate seed projects. Only flip this to true against an
// empty aiw_db when you deliberately want sample data.
const ENABLE_DEV_SEED = false;

/* ------------------------------------------------------------
   Message Listener
------------------------------------------------------------ */
function initMessageListener(): void {
  chrome.runtime.onMessage.addListener((rawMessage) => {
    const message = rawMessage as AiwMessage;
    switch (message.type) {
      case "CAPTURE_SELECTION":
        handleCaptureSelection(
          message.selectionText,
          message.sourceUrl,
          message.sourceTitle,
        );
        break;
      case "CAPTURE_LINK":
        handleCaptureLink(
          message.linkUrl,
          message.sourceUrl,
          message.sourceTitle,
        );
        break;
      case "RUN_COMMAND":
        // v0.12 keyboard shortcuts. Saving the selection is the same
        // path as right-click "Save to Workspace"; the others act on
        // the floating UI, which listens for this document event.
        if (message.command === "save-selection") {
          const selected = document.getSelection()?.toString().trim() ?? "";
          if (selected) {
            handleCaptureSelection(selected, location.href, document.title);
          } else {
            showToast("Select some text first, then press Alt+Shift+S");
          }
        } else {
          document.dispatchEvent(
            new CustomEvent(SHORTCUT_EVENT, { detail: message.command }),
          );
        }
        break;
      case "WORKSPACE_CHANGED":
        // Another tab changed the shared workspace: reload what we
        // show. Deliberately NOT a mutation on this tab.
        document.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED_EVENT));
        break;
    }
  });
}

/* ------------------------------------------------------------
   Development helper (optional seed data)
------------------------------------------------------------ */
async function seedDevDataOnce(): Promise<void> {
  const flag = await chrome.storage.local.get("aiw_dev_seeded");
  if (flag.aiw_dev_seeded === true) return;

  try {
    await createProject("Empty Project");

    const singleItemProject = await createProject("Single Item Project");
    await createItem(
      singleItemProject.id,
      "note",
      "First Note",
      "This project contains exactly one item.",
      {
        createdFrom: "manual",
      },
    );

    const multiItemProject = await createProject("Multi Item Project");
    await createItem(
      multiItemProject.id,
      "note",
      "Research Notes",
      "Collected findings from testing.",
      {
        createdFrom: "manual",
      },
    );
    await createItem(
      multiItemProject.id,
      "task",
      "Implement Selection",
      "Add selectedItemId runtime state.",
      {
        createdFrom: "manual",
      },
    );
    await createItem(
      multiItemProject.id,
      "link",
      "Architecture Reference",
      "https://example.com",
      {
        sourceUrl: "https://example.com",
        createdFrom: "link",
      },
    );

    await chrome.storage.local.set({ aiw_dev_seeded: true });
  } catch (error) {
    // Seed failure must never crash bootstrap.
    // The extension is fully functional without seed data.
    console.warn("[AIW] Dev seed failed (non-fatal):", error);
  }
}

/* ------------------------------------------------------------
   Bootstrap entrypoint
------------------------------------------------------------ */
async function bootstrap(): Promise<void> {
  // Step 1: mount the floating UI and keep it mounted across SPA navigation
  await startFloatingUi(injectFloatingAssets);

  // Step 2: register cross-context message listener
  initMessageListener();

  // Step 3: move a pre-v0.9 workspace into the extension database.
  // Never throws; retries on the next load if it fails.
  await runLegacyMigration();

  // Step 3b: if this tab was opened by "New chat in …" (v0.11), put the
  // waiting context pack in the prompt box. Never throws; never sends.
  void receivePendingPack(adapterForPage());

  // Step 3c (v0.14): if the Compare tab opened this chat, run its job
  // (put the prompt in, send it, report the reply). Never throws.
  initCompareJobs(adapterForPage());

  // Development builds only (compiled out of releases): Alt+Shift+R
  // reloads the extension and this page, for the live test bench.
  if (__AIW_DEV__) {
    installDevReload({
      doc: document,
      send: (message) => void chrome.runtime.sendMessage(message).catch(() => undefined),
      reloadPage: () => location.reload(),
    });
    installDevCompareHook(adapterForPage());
  }

  // Step 4: optional dev initialization (disabled by default — see flag)
  if (ENABLE_DEV_SEED) {
    await seedDevDataOnce();
  }
}

/* ------------------------------------------------------------
   Run-once guard + safe startup (fail-safe entrypoint)
------------------------------------------------------------ */
const AIW_GLOBAL = globalThis as typeof globalThis & {
  __aiwContentBooted?: boolean;
};

if (AIW_GLOBAL.__aiwContentBooted) {
  console.debug(
    "[AIW] content script already booted in this document — skipping duplicate bootstrap.",
  );
} else {
  AIW_GLOBAL.__aiwContentBooted = true;

  bootstrap().catch((err) => {
    console.error("[AIW] floating UI bootstrap failed:", err);
  });
}
