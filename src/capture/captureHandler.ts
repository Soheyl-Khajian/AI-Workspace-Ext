// src/capture/captureHandler.ts
// ------------------------------------------------------------
// CAPTURE HANDLER
// ------------------------------------------------------------
//
// Responsibility:
// - handle incoming CAPTURE_SELECTION / CAPTURE_LINK messages
//   from the service worker
// - mint the captured selection as a snippet item, or the captured
//   link as a link item
// - where it goes (selected project or Inbox), the toast and the UI
//   reload are saveToWorkspace's job, shared with the chat-site
//   save actions since v0.10
//
// IMPORTANT:
// - NO DOM access
// - NO rendering logic
// - NO UI state mutation
// - NO messaging vocabulary: this layer speaks CaptureKind, not
//   message type literals. bootstrap translates messages into
//   handler calls, and each public handler owns its own kind.
//
// Data flow:
// handleCaptureSelection(selectionText, sourceUrl, sourceTitle?)
// handleCaptureLink(linkUrl, sourceUrl, sourceTitle?)
//   → saveToWorkspace (snippet | link)
// ------------------------------------------------------------

import { saveToWorkspace } from "./saveToWorkspace";
import { siteForUrl } from "../sites/registry";
import { showToast } from "../ui/shared/showToast";

// ------------------------------------------------------------
// CONSTANTS
// ------------------------------------------------------------

const TITLE_MAX_LENGTH = 60;

// ------------------------------------------------------------
// CAPTURE KIND
//
// Internal vocabulary for the two capture workflows. Deliberately
// NOT the message type literals: which item type to mint is this
// module's decision, not the transport's.
// ------------------------------------------------------------

type CaptureKind = "selection" | "link";

// ------------------------------------------------------------
// TITLE BUILDER
// ------------------------------------------------------------

function buildTitle(capturedText: string): string {
  const trimmed = capturedText.trim();
  if (trimmed.length <= TITLE_MAX_LENGTH) return trimmed;
  return trimmed.slice(0, TITLE_MAX_LENGTH) + "...";
}

// ------------------------------------------------------------
// CAPTURE WORKFLOW
//
// One shared workflow, two minting branches. capturedText is the
// item payload: the selected text for snippets, the link URL for
// links.
// ------------------------------------------------------------

async function capture(
  kind: CaptureKind,
  capturedText: string,
  sourceUrl: string,
  sourceTitle?: string,
): Promise<void> {
  // Guard: an empty payload should never reach here, but be defensive.
  if (!capturedText.trim()) return;

  await saveToWorkspace({
    type: kind === "link" ? "link" : "snippet",
    title: buildTitle(capturedText),
    content: capturedText,
    meta: {
      createdFrom: kind,
      sourceUrl,
      sourceTitle,
      site: siteForUrl(sourceUrl),
    },
  });
}

// ------------------------------------------------------------
// PUBLIC API
//
// Each handler OWNS its capture kind -- callers cannot inject the
// wrong one. Both are void functions intentionally: the message
// listener cannot await async work, so this is fire-and-forget.
// Errors are caught internally so they never become silent
// unhandled rejections.
// ------------------------------------------------------------

export function handleCaptureSelection(
  selectionText: string,
  sourceUrl: string,
  sourceTitle?: string,
): void {
  capture("selection", selectionText, sourceUrl, sourceTitle).catch((error) => {
    console.error("[AIW] Capture selection failed:", error);
    showToast("Couldn't save to workspace");
  });
}

export function handleCaptureLink(
  linkUrl: string,
  sourceUrl: string,
  sourceTitle?: string,
): void {
  capture("link", linkUrl, sourceUrl, sourceTitle).catch((error) => {
    console.error("[AIW] Capture link failed:", error);
    showToast("Couldn't save to workspace");
  });
}
