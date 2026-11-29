// src/ui/features/chat/chatActions.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// CHAT ACTIONS — WHAT ACTUALLY GETS SAVED
// ------------------------------------------------------------
// Runs the save workflows against a hand-written Claude fixture and
// the real storage path (client -> in-process server -> fake
// IndexedDB), then reads back what was stored.
// ------------------------------------------------------------

import { beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import claudeComplete from "../../../sites/claude/__fixtures__/complete.html?raw";
import claudeStreaming from "../../../sites/claude/__fixtures__/streaming.html?raw";
import { createAdapter } from "../../../sites/createAdapter";
import { claudeConfig } from "../../../sites/claude/selectors";
import { listAllItems, listProjects } from "../../../storage";
import { resetSessionState } from "../../core/sessionState";
import {
  buildTranscript,
  codeTitle,
  insertIntoChat,
  saveCodeBlock,
  saveConversation,
  saveMessage,
} from "./chatActions";

vi.mock("../../shared/copyToClipboard", () => ({
  copyToClipboard: vi.fn(async () => true),
}));

function load(html: string): void {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.replaceChild(
    document.adoptNode(parsed.documentElement),
    document.documentElement,
  );
}

beforeEach(() => {
  indexedDB = new IDBFactory();
  resetSessionState();
  window.history.replaceState({}, "", "/chat/abc-123");
  load(claudeComplete);
});

describe("saving from a chat", () => {
  it("saves one reply as a Markdown snippet with chat provenance, into the Inbox", async () => {
    const adapter = createAdapter(claudeConfig);
    await saveMessage(adapter, adapter.listMessages()[1]);

    const [item] = await listAllItems();
    expect(item.type).toBe("snippet");
    expect(item.title).toBe(
      "Sorting puts items in order. Merge sort is a safe default.",
    );
    expect(item.content).toContain("```python\ndef bubble_sort(arr):");
    expect(item.meta).toEqual({
      createdFrom: "message",
      site: "claude",
      sourceUrl: expect.stringContaining("/chat/abc-123"),
      sourceTitle: "Sorting basics",
    });
    expect((await listProjects()).map((p) => p.name)).toEqual(["Inbox"]);
  });

  it("saves a code block as fenced code titled with its language", async () => {
    const adapter = createAdapter(claudeConfig);
    const answer = adapter.listMessages()[1];
    await saveCodeBlock(adapter, answer, answer.codeBlocks()[1]);

    const [item] = await listAllItems();
    expect(item.title).toBe("Code (javascript) · Sorting basics");
    expect(item.content).toBe(
      "```javascript\nconst sorted = [3, 1, 2].sort();\nconsole.log(sorted);\n```",
    );
    expect(item.meta.createdFrom).toBe("code");
  });

  it("saves the whole conversation as one transcript", async () => {
    const adapter = createAdapter(claudeConfig);
    await saveConversation(adapter);

    const [item] = await listAllItems();
    expect(item.type).toBe("conversation");
    expect(item.title).toBe("Sorting basics");
    expect(item.content).toMatch(
      /^# Sorting basics\n\nSaved from Claude · .*\/chat\/abc-123\n\n\*\*You:\*\*\n\nExplain sorting/,
    );
    expect(item.content).toContain("**Claude:**\n\nSorting puts items in order.");
    expect(item.content).toContain("**You:**\n\nWhich is fastest?");
  });

  it("refuses to save a reply that is still being written", async () => {
    load(claudeStreaming);
    const adapter = createAdapter(claudeConfig);
    await saveMessage(adapter, adapter.listMessages().at(-1)!);
    expect(await listAllItems()).toEqual([]);
  });

  it("marks a still-streaming last reply in a saved transcript", () => {
    load(claudeStreaming);
    const adapter = createAdapter(claudeConfig);
    expect(buildTranscript(adapter, adapter.listMessages())).toMatch(
      /in computing, and\n\n\*\(still being written when saved\)\*$/,
    );
  });

  it("cuts long code titles", () => {
    const title = codeTitle({ el: document.body, code: "x", language: "python" }, "y".repeat(80));
    expect(title.length).toBe(63);
    expect(title.startsWith("Code (python) · yyy")).toBe(true);
  });
});

describe("insertIntoChat", () => {
  it("copies instead when the page has no chat adapter", async () => {
    expect(await insertIntoChat(null, "Some text")).toBe("copied");
  });

  it("inserts when the prompt box takes it", async () => {
    const adapter = createAdapter(claudeConfig);
    const composer = adapter.composer()!;
    composer.addEventListener("paste", (event) => {
      event.preventDefault();
      composer.append(
        document.createTextNode(
          (event as ClipboardEvent).clipboardData?.getData("text/plain") ?? "",
        ),
      );
    });
    expect(await insertIntoChat(adapter, "Pack")).toBe("inserted");
  });
});
