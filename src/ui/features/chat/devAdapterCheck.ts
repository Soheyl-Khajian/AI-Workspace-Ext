// src/ui/features/chat/devAdapterCheck.ts
// ------------------------------------------------------------
// DEV-ONLY ADAPTER CHECK (Alt+Shift+A)
// ------------------------------------------------------------
//
// For the owner's live testing on real, logged-in accounts: shows,
// ON SCREEN ONLY, what the site adapter reads from the current page,
// so a site change is spotted without exporting any page content.
// Nothing is stored, copied or sent. Click the report to close it.
//
// Compiled into development builds only: the composition root wires
// it behind __AIW_DEV__, which release builds define as false, so
// esbuild drops it from the release bundle entirely.
// ------------------------------------------------------------

import type { EventBinding } from "../../core/eventBindings";
import { asListener } from "../../core/eventBindings";
import type { SiteAdapter } from "../../../sites/types";
import { SITE_LABELS } from "../../../models/site";
import { titleFrom } from "../../../sites/text";

export function buildAdapterReport(adapter: SiteAdapter): string {
  const lines = [`AI Workspace · adapter check (${SITE_LABELS[adapter.site]})`];
  try {
    const messages = adapter.listMessages();
    const user = messages.filter((m) => m.role === "user").length;
    const streaming = messages.filter((m) => m.isStreaming).length;
    const blocks = messages.flatMap((m) => m.codeBlocks());
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    const lastMarkdown = last?.toMarkdown() ?? "";

    lines.push(
      `Conversation page: ${adapter.isConversationPage() ? "yes" : "no"}`,
      `Messages: ${messages.length} (${user} you, ${messages.length - user} assistant), streaming: ${streaming}`,
      `Code blocks: ${blocks.length}${blocks.length ? ` (${blocks.map((b) => b.language ?? "?").join(", ")})` : ""}`,
      `Prompt box: ${adapter.composer() ? "found" : "MISSING"}`,
      `Title: ${adapter.conversation().title}`,
      last
        ? `Last reply as Markdown: ${lastMarkdown.length} chars, starts "${titleFrom(lastMarkdown, 50)}"`
        : "Last reply: none found",
    );
  } catch (error) {
    lines.push(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
  }
  return lines.join("\n");
}

export function createDevAdapterCheck(deps: {
  adapter: SiteAdapter;
  rootEl: HTMLElement;
}): { bindings: EventBinding[]; destroy: () => void } {
  let reportEl: HTMLElement | null = null;

  function close(): void {
    reportEl?.remove();
    reportEl = null;
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (!(event.altKey && event.shiftKey && event.code === "KeyA")) return;
    event.preventDefault();
    close();
    const el = deps.rootEl.ownerDocument.createElement("pre");
    el.className = "aiw-dev-report";
    el.textContent = buildAdapterReport(deps.adapter) + "\n\n(click to close)";
    el.addEventListener("click", close);
    deps.rootEl.append(el);
    reportEl = el;
  }

  return {
    bindings: [[document, "keydown", asListener(handleKeyDown)]],
    destroy: close,
  };
}
