// src/ui/features/items/splitConversation.test.ts
// The split workflow against real (in-process) storage: one snippet
// per message, provenance carried over, the conversation kept.

import { beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import { createItem, createProject, listItemsByProject } from "../../../storage";
import { setSelectedProjectId } from "../../core/sessionState";
import { createItemsController } from "./itemsController";

const TRANSCRIPT = [
  "# Sorting",
  "",
  "Saved from Claude · https://claude.ai/chat/x",
  "",
  "**You:**",
  "",
  "Explain sorting",
  "",
  "**Claude:**",
  "",
  "Sorting puts things in order.",
].join("\n");

beforeEach(() => {
  indexedDB = new IDBFactory();
});

describe("splitConversation", () => {
  it("creates one snippet per message and keeps the conversation", async () => {
    const project = await createProject("P");
    setSelectedProjectId(project.id);
    const conversation = await createItem(project.id, "conversation", "Sorting", TRANSCRIPT, {
      createdFrom: "conversation",
      site: "claude",
      sourceUrl: "https://claude.ai/chat/x",
      sourceTitle: "Sorting",
    });
    const notify = vi.fn();
    const controller = createItemsController({ onStateChange: () => {}, notify });

    await controller.splitConversation(conversation, TRANSCRIPT);

    const items = await listItemsByProject(project.id);
    const snippets = items.filter((i) => i.type === "snippet");
    expect(items.some((i) => i.id === conversation.id)).toBe(true);
    expect(snippets.map((s) => s.content).sort()).toEqual(
      ["Explain sorting", "Sorting puts things in order."].sort(),
    );
    expect(snippets[0].meta).toEqual({
      createdFrom: "message",
      site: "claude",
      sourceUrl: "https://claude.ai/chat/x",
      sourceTitle: "Sorting",
    });
    expect(notify).toHaveBeenCalledWith("Split into 2 items. The conversation is kept.");
  });

  it("says so when there is nothing to split", async () => {
    const project = await createProject("P");
    setSelectedProjectId(project.id);
    const notify = vi.fn();
    const controller = createItemsController({ onStateChange: () => {}, notify });
    const item = await createItem(project.id, "conversation", "x", "plain text", { createdFrom: "manual" });

    await controller.splitConversation(item, "plain text");

    expect(notify).toHaveBeenCalledWith("No messages found to split");
    expect(await listItemsByProject(project.id)).toHaveLength(1);
  });
});
