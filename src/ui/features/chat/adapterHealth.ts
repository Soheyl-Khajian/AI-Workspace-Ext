// src/ui/features/chat/adapterHealth.ts
// ------------------------------------------------------------
// ADAPTER HEALTH (IS THIS SITE STILL READABLE?)
// ------------------------------------------------------------
//
// Chat sites change their pages without notice. When the adapter's
// selectors stop matching, saving silently stops working; this
// module makes that visible instead:
//
// - on a conversation page, every few seconds: are there messages,
//   and is there a prompt box?
// - two failed checks IN A ROW (so a page that is still loading never
//   trips it) mark the root data-adapter-health="degraded": the orb
//   shows a small dot and explains itself in its tooltip, and the
//   console gets ONE warning per page
// - the next good check clears it
//
// IMPORTANT:
// - read-only and quiet: no toasts, no network, nothing stored
// ------------------------------------------------------------

import type { SiteAdapter } from "../../../sites/types";
import { SITE_LABELS } from "../../../models/site";

export const HEALTH_INTERVAL_MS = 4000;
const FAILURES_BEFORE_DEGRADED = 2;

export type HealthReport = {
  conversationPage: boolean;
  messages: number;
  composer: boolean;
  /** Healthy, or not a conversation page (nothing to judge). */
  ok: boolean;
};

export function assessHealth(adapter: SiteAdapter): HealthReport {
  try {
    const conversationPage = adapter.isConversationPage();
    const messages = conversationPage ? adapter.listMessages().length : 0;
    const composer = adapter.composer() !== null;
    return {
      conversationPage,
      messages,
      composer,
      ok: !conversationPage || (messages > 0 && composer),
    };
  } catch {
    return { conversationPage: true, messages: 0, composer: false, ok: false };
  }
}

export function startHealthMonitor(deps: {
  adapter: SiteAdapter;
  rootEl: HTMLElement;
  orbButtonEl: HTMLElement;
  /** The orb's normal tooltip, restored when the page is readable again. */
  defaultTitle?: string;
  intervalMs?: number;
}): () => void {
  let failures = 0;
  let warned = false;
  const label = SITE_LABELS[deps.adapter.site];

  function check(): void {
    if (document.visibilityState === "hidden") return;
    const report = assessHealth(deps.adapter);
    failures = report.ok ? 0 : failures + 1;
    const degraded = failures >= FAILURES_BEFORE_DEGRADED;

    if (degraded) {
      deps.rootEl.dataset.adapterHealth = "degraded";
      deps.orbButtonEl.title = `Saving from ${label} isn't available on this page right now`;
      if (!warned) {
        warned = true;
        console.warn(
          `[AIW] ${label} adapter can't read this page (messages: ${report.messages}, prompt box: ${report.composer ? "found" : "missing"}). The site may have changed; see src/sites/${deps.adapter.site}/selectors.ts.`,
        );
      }
    } else if (deps.rootEl.dataset.adapterHealth === "degraded") {
      delete deps.rootEl.dataset.adapterHealth;
      if (deps.defaultTitle) deps.orbButtonEl.title = deps.defaultTitle;
      else deps.orbButtonEl.removeAttribute("title");
    }
  }

  const timer = setInterval(check, deps.intervalMs ?? HEALTH_INTERVAL_MS);
  return () => clearInterval(timer);
}
