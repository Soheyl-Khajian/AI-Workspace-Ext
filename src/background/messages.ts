// src/background/messages.ts
// ------------------------------------------------------------
// CROSS-CONTEXT MESSAGE TYPES
// ------------------------------------------------------------
//
// Responsibility:
// - define all messages passed between extension contexts
// - define the response (ack) shapes those messages answer with
// - provide a shared type contract for senders and listeners
//
// IMPORTANT:
// - NO logic
// - NO Chrome API calls
// - pure types only
//
// To add a new message type:
// 1. define a new named type with a unique "type" literal
// 2. add it to the AiwMessage union
// ------------------------------------------------------------

import type { BackupDocument, SnapshotReason } from "../models/backup";
import type { WorkspaceSnapshot } from "../storage/facade";
import type { StorageOp } from "../storage/storageServer";
import type { SiteId } from "../models/site";

export type CaptureSelectionMessage = {
  type: "CAPTURE_SELECTION";
  selectionText: string;
  sourceUrl: string;
  sourceTitle?: string;
};

/**
 * Service worker -> content script: "save this right-clicked link".
 * linkUrl is the captured payload; sourceUrl/sourceTitle identify the
 * page it was found on. sourceTitle is optional end to end: absent
 * means absent, never "".
 */
export type CaptureLinkMessage = {
  type: "CAPTURE_LINK";
  linkUrl: string;
  sourceUrl: string;
  sourceTitle?: string;
};

/**
 * Content script -> service worker: "persist this finished backup".
 * Carries the raw document plus the trigger that demanded it. The
 * message carries no clock: the writer stamps savedAt at
 * persistence time.
 */
export type AutoBackupSnapshotMessage = {
  type: "AUTO_BACKUP_SNAPSHOT";
  reason: SnapshotReason;
  backup: BackupDocument;
};

/**
 * Service worker -> sender, answering AUTO_BACKUP_SNAPSHOT.
 * `ok: true` means the ring-buffer write COMMITTED -- only then may
 * the sender call policy.snapshotTaken().
 */
export type AutoBackupAck = {
  ok: boolean;
};

/**
 * Content script -> service worker: "run this storage operation".
 * Answered with a StorageCallResponse (see storageServer.ts). args
 * travel through Chrome's JSON serialization, so they must be plain
 * data.
 */
export type StorageCallMessage = {
  type: "STORAGE_CALL";
  op: StorageOp;
  args: unknown[];
};

/**
 * Service worker -> every OTHER supported tab: "the workspace changed
 * somewhere else; reload what you show". Carries no data and is NOT
 * a mutation on the receiving tab (auto-backup must not count it).
 */
export type WorkspaceChangedMessage = {
  type: "WORKSPACE_CHANGED";
};

/**
 * Content script (on chatgpt.com) -> service worker: "here is the
 * pre-v0.9 workspace read from this page's origin; migrate it".
 * Answered with a LegacyMigrationResult.
 */
export type LegacyMigrateMessage = {
  type: "LEGACY_MIGRATE";
  snapshot: WorkspaceSnapshot;
};

export type LegacyMigrationResult =
  | { status: "already-done" }
  | { status: "nothing-to-migrate" }
  | { status: "migrated"; projectsAdded: number; itemsAdded: number }
  | { status: "failed"; error: string };

/**
 * Content script -> service worker (v0.11): "open a new chat on `site`
 * with this pack waiting in its prompt box". Answered with
 * OpenChatResult.
 */
export type OpenChatWithPackMessage = {
  type: "OPEN_CHAT_WITH_PACK";
  site: SiteId;
  text: string;
};

export type OpenChatResult = { ok: true } | { ok: false; error: string };

/**
 * Content script (in a freshly opened tab) -> service worker: "is a
 * pack waiting for this tab?" Answered with the text or null; the
 * pack is handed over once.
 */
export type TakePendingPackMessage = {
  type: "TAKE_PENDING_PACK";
};

/** The keyboard shortcuts (manifest "commands"), v0.12. */
export type ShortcutCommand = "toggle-orb" | "save-selection" | "insert-pack" | "ask-all";

/**
 * Service worker -> the tab a shortcut was pressed in (v0.12): "do
 * what this shortcut's button does".
 */
export type RunCommandMessage = {
  type: "RUN_COMMAND";
  command: ShortcutCommand;
};

// ------------------------------------------------------------
// COMPARE (v0.14, docs/design/v0.14-compare.md)
// ------------------------------------------------------------
// The Compare tab (an extension page) opens one chat tab per site and
// drives it through these. The service worker is not involved: an
// extension page receives runtime messages from content scripts
// directly, and stays alive for the whole session (D23).

/** One prompt for one site's chat, in one round of a Compare session. */
export type CompareJob = {
  sessionId: string;
  round: number;
  site: SiteId;
  text: string;
};

/** Why a column has no (complete) answer. */
export type CompareProblem =
  | "not-logged-in"
  | "site-check"
  | "no-composer"
  | "insert-failed"
  | "no-send-button"
  | "not-sent"
  | "no-reply"
  | "stalled";

export type CompareStatus = "sending" | "writing" | "done" | "problem";

/**
 * Chat tab -> Compare tab, on load: "is there a job for this tab?"
 * Answered (with a CompareJob or null) only by the Compare tab that
 * opened it.
 */
export type CompareTakeJobMessage = {
  type: "COMPARE_TAKE_JOB";
};

/** Compare tab -> an already open chat tab: the next round's prompt. */
export type CompareRunMessage = {
  type: "COMPARE_RUN";
  job: CompareJob;
};

/**
 * Compare tab -> a chat tab (D24, "Continue with only …"): put this in
 * the prompt box, replacing what's there. NEVER sends.
 */
export type CompareInsertMessage = {
  type: "COMPARE_INSERT";
  text: string;
};

/** Chat tab -> Compare tab: how this site's answer is going. */
export type CompareProgressMessage = {
  type: "COMPARE_PROGRESS";
  sessionId: string;
  round: number;
  site: SiteId;
  status: CompareStatus;
  /** The answer so far, as Markdown ("" until it starts). */
  markdown: string;
  chatUrl: string;
  problem?: CompareProblem;
  /** Was the chat tab hidden when this was sent? (measures throttling) */
  hidden: boolean;
  /**
   * "done", but the site still marks the reply as being written: only
   * seen in hidden tabs (Gemini finishes rendering when shown, live Dec
   * 2026). The text may still change; opening the chat settles it.
   */
  unsettled?: boolean;
  /** Development builds only: what the tab saw, for the test bench. */
  debug?: string;
};

/**
 * Content script -> service worker: open the Compare tab next to this
 * one, optionally with a prompt (Alt+Shift+C takes the prompt box's text).
 */
export type OpenCompareMessage = {
  type: "OPEN_COMPARE";
  prompt?: string;
  /** Development builds only (live test bench): ask at once. */
  devAutostart?: boolean;
  /** Development builds only: which sites to ask (default all). */
  devSites?: SiteId[];
};

/**
 * Content script -> service worker, DEVELOPMENT BUILDS ONLY (B0 test
 * bench): "reload the extension" (Alt+Shift+R, content/devReload.ts).
 */
export type DevReloadMessage = {
  type: "DEV_RELOAD";
};

/**
 * DEVELOPMENT BUILDS ONLY (test bench): drive an open Compare tab from
 * a chat tab, since Claude in Chrome can't click in extension pages.
 */
export type DevCompareActionMessage = {
  type: "DEV_COMPARE_ACTION";
  action: "pick" | "again" | "only" | "retry";
  site?: SiteId;
  prompt?: string;
};

export type AiwMessage =
  | CaptureSelectionMessage
  | CaptureLinkMessage
  | AutoBackupSnapshotMessage
  | StorageCallMessage
  | WorkspaceChangedMessage
  | LegacyMigrateMessage
  | OpenChatWithPackMessage
  | TakePendingPackMessage
  | RunCommandMessage
  | DevReloadMessage
  | CompareTakeJobMessage
  | CompareRunMessage
  | CompareInsertMessage
  | CompareProgressMessage
  | OpenCompareMessage
  | DevCompareActionMessage;
