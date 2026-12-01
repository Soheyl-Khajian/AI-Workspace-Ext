// src/content/devCompareHook.ts
// ------------------------------------------------------------
// DEV-ONLY COMPARE TEST HOOK (Alt+Shift+K) — live test bench
// ------------------------------------------------------------
//
// Claude in Chrome can't open extension pages, so it can't click in
// the Compare tab. In DEVELOPMENT builds only:
// - Alt+Shift+K on a chat site opens Compare with what's in this
//   prompt box AND asks at once (users always click "Ask all three",
//   D16; release builds have none of this);
// - every tab shows the Compare session's state, summarised, in
//   <html data-aiw-dev-compare="…">, where the test bench reads it.
//   Summary only (status, sizes, counts, the first words): the test
//   reads results on screen, nothing is saved (D7).
//
// Compiled out of releases: bootstrap calls it behind __AIW_DEV__.
// ------------------------------------------------------------

import type { AiwMessage } from "../background/messages";
import { DEV_COMPARE_MIRROR_KEY } from "../compare/compareKeys";
import type { CompareSession } from "../compare/compareSession";
import { buildMap } from "../compare/disagreement/buildMap";
import type { SiteAdapter } from "../sites/types";
import { SITE_IDS, type SiteId } from "../models/site";

export function summarizeSession(session: CompareSession): unknown {
  return session.rounds.map((round, index) => ({
    round: index,
    pick: round.pick ?? null,
    map: (() => {
      const done = Object.fromEntries(
        Object.entries(round.answers)
          .filter(([, a]) => a!.status === "done")
          .map(([s, a]) => [s, a!.markdown]),
      );
      if (Object.keys(done).length < 2) return null;
      const m = buildMap(done);
      const row = (r: (typeof m.differ)[number]) =>
        `${r.label}: ${Object.entries(r.claims).map(([s, c]) => `${s}=${c!.raw}`).join(" | ")}`;
      return { comparable: m.comparable, differ: m.differ.slice(0, 6).map(row), agree: m.agree.length, only: m.only.length };
    })(),
    answers: Object.fromEntries(
      Object.entries(round.answers).map(([site, a]) => [
        site,
        {
          status: a!.status,
          problem: a!.problem ?? null,
          chars: a!.markdown.length,
          start: a!.markdown.slice(0, 60),
          updates: a!.updates,
          hiddenUpdates: a!.hiddenUpdates,
          debug: a!.debug ?? null,
        },
      ]),
    ),
  }));
}

export function installDevCompareHook(adapter: SiteAdapter | null): void {
  document.addEventListener(
    "keydown",
    (event) => {
      if (!(event.altKey && event.shiftKey && !event.ctrlKey && event.code === "KeyK")) return;
      event.preventDefault();
      const raw = adapter?.composer()?.innerText.trim() || "Reply with one short sentence: what is 2 + 2?";
      // "!pick claude", "!again <prompt>", "!only <prompt>", "!retry gemini":
      // drive the open Compare tab instead of starting a new one.
      const action = raw.match(/^!(pick|again|only|retry)\s*(\S*)\s*([\s\S]*)$/);
      if (action) {
        const [, name, first, rest] = action;
        const isSite = (SITE_IDS as readonly string[]).includes(first);
        void chrome.runtime
          .sendMessage({
            type: "DEV_COMPARE_ACTION",
            action: name as "pick",
            site: isSite ? (first as SiteId) : undefined,
            prompt: isSite ? rest : `${first} ${rest}`.trim(),
          } satisfies AiwMessage)
          .catch(() => undefined);
        return;
      }
      // "@gemini,claude Question" asks only those sites.
      const only = raw.match(/^@([a-z,]+)\s+([\s\S]*)$/);
      const devSites = only ? (only[1].split(",").filter((s) => (SITE_IDS as readonly string[]).includes(s)) as SiteId[]) : undefined;
      const prompt = only ? only[2] : raw;
      void chrome.runtime
        .sendMessage({ type: "OPEN_COMPARE", prompt, devAutostart: true, devSites } satisfies AiwMessage)
        .catch(() => undefined);
    },
    true,
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[DEV_COMPARE_MIRROR_KEY]) return;
    const session = changes[DEV_COMPARE_MIRROR_KEY].newValue as CompareSession | undefined;
    document.documentElement.dataset.aiwDevCompare = session ? JSON.stringify(summarizeSession(session)) : "";
  });
}
