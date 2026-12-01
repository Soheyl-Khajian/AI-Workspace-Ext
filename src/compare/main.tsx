// src/compare/main.tsx
// ------------------------------------------------------------
// THE COMPARE TAB (v0.14, D23) — entry point and chrome.* wiring
// ------------------------------------------------------------
//
// Responsibility:
// - wire the controller to real tabs and messages: open the chat tabs
//   in the background next to this tab, answer COMPARE_TAKE_JOB, take
//   COMPARE_PROGRESS, notice closed tabs
// - load what the view needs: theme, font, current project and its
//   standing context (instructions + pinned items), the D16 flag
// - render ComparePage on every change
//
// IMPORTANT:
// - this page is the session's home: it stays alive while answers
//   stream (the service worker would be stopped when idle)
// - storage goes through the normal storage client (STORAGE_CALL)
// ------------------------------------------------------------

import { createRoot } from "react-dom/client";
import { createElement } from "react";
import type { AiwMessage, CompareJob } from "../background/messages";
import type { SiteId } from "../models/site";
import { listItemsByProject, listProjects } from "../storage/index";
import { buildPack, estimateTokens } from "../ui/features/pack/buildPack";
import { parseSettings } from "../ui/features/settings/settings";
import { loadUiFont, UI_FONT_PATH } from "../content/loadFont";
import { createCompareController } from "./compareController";
import { ComparePage, type PackInfo } from "./ComparePage";
import type { CompareSession } from "./compareSession";
import { COMPARE_PROMPT_KEY, COMPARE_SEND_OK_KEY as SEND_OK_KEY, DEV_COMPARE_MIRROR_KEY } from "./compareKeys";

const CURRENT_PROJECT_KEY = "aiw_current_project";
const SETTINGS_KEY = "aiw_settings";

async function loadPack(projectId: string | null): Promise<{ name: string | null; pack: PackInfo | null }> {
  if (!projectId) return { name: null, pack: null };
  const project = (await listProjects()).find((p) => p.id === projectId);
  if (!project) return { name: null, pack: null };
  const pinned = (await listItemsByProject(project.id)).filter((i) => i.pinned);
  const text = buildPack({ projectName: project.name, instructions: project.instructions, items: pinned });
  if (!text) return { name: project.name, pack: null };
  const parts = [
    project.instructions?.trim() ? "Instructions" : "",
    pinned.length ? `${pinned.length} pinned item${pinned.length === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return { name: project.name, pack: { text, summary: `${parts.join(" + ")} · ≈${estimateTokens(text)} tokens` } };
}

async function main(): Promise<void> {
  const rootEl = document.getElementById("aiw-floating-root")!;
  loadUiFont(document.fonts as never, chrome.runtime.getURL(UI_FONT_PATH));

  const stored = await chrome.storage.local.get([SETTINGS_KEY, CURRENT_PROJECT_KEY, SEND_OK_KEY]);
  rootEl.dataset.theme = parseSettings(stored[SETTINGS_KEY]).theme;
  const projectId = typeof stored[CURRENT_PROJECT_KEY] === "string" ? (stored[CURRENT_PROJECT_KEY] as string) : null;
  let sendExplained = stored[SEND_OK_KEY] === true;

  const handoff = await chrome.storage.session.get(COMPARE_PROMPT_KEY);
  await chrome.storage.session.remove(COMPARE_PROMPT_KEY);
  const initial = (handoff[COMPARE_PROMPT_KEY] ?? {}) as {
    prompt?: string;
    devAutostart?: boolean;
    devSites?: SiteId[];
  };

  const { name: projectName, pack } = await loadPack(projectId).catch(() => ({ name: null, pack: null }));
  const self = await chrome.tabs.getCurrent();
  let opened = 0;

  const controller = createCompareController(
    {
      openTab: async (url) => {
        const tab = await chrome.tabs.create({
          url,
          active: false,
          openerTabId: self?.id,
          index: self ? self.index + 1 + opened++ : undefined,
        });
        return tab.id;
      },
      sendToTab: async (tabId, job: CompareJob) => {
        await chrome.tabs.sendMessage(tabId, { type: "COMPARE_RUN", job } satisfies AiwMessage);
      },
      focusTab: (tabId) => {
        void chrome.tabs.update(tabId, { active: true });
      },
      closeTab: (tabId) => {
        void chrome.tabs.remove(tabId).catch(() => undefined);
      },
      newId: () => crypto.randomUUID(),
      now: Date.now,
      onChange: (session) => render(session),
    },
    projectId,
  );

  chrome.runtime.onMessage.addListener((message: AiwMessage, sender, sendResponse) => {
    if (message.type === "COMPARE_TAKE_JOB") {
      const job = controller.takeJob(sender.tab?.id);
      // Only the Compare tab that opened this chat answers.
      if (!job) return undefined;
      sendResponse(job);
      return undefined;
    }
    if (message.type === "COMPARE_PROGRESS") controller.progress(message);
    return undefined;
  });
  chrome.tabs.onRemoved.addListener((tabId) => controller.tabClosed(tabId));

  const root = createRoot(rootEl);
  function render(session: CompareSession): void {
    if (__AIW_DEV__) void chrome.storage.local.set({ [DEV_COMPARE_MIRROR_KEY]: session });
    root.render(
      createElement(ComparePage, {
        session,
        projectName,
        pack,
        initialPrompt: initial.prompt ?? "",
        sendExplained,
        hasChat: controller.hasChat,
        onExplained: () => {
          sendExplained = true;
          void chrome.storage.local.set({ [SEND_OK_KEY]: true });
        },
        onAsk: (prompt: string, sites: SiteId[], includePack: boolean) => {
          void controller.ask(prompt, sites, includePack ? pack?.text : undefined);
        },
        onRetry: (site: SiteId) => void controller.retry(site),
        onPick: (site: SiteId) => controller.pick(site),
        onOpenChat: (site: SiteId) => controller.openChat(site),
        onCloseChats: () => {
          controller.closeChats();
          render(controller.session());
        },
      }),
    );
  }
  render(controller.session());

  // Development builds only (live test bench): start at once with the
  // handed-over prompt. Users always click "Ask all three" (D16).
  if (__AIW_DEV__ && initial.devAutostart && initial.prompt) {
    void controller.ask(initial.prompt, initial.devSites?.length ? initial.devSites : ["chatgpt", "claude", "gemini"]);
  }
}

void main();
