// src/ui/features/items/ItemsPanel.test.tsx
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// ITEMS PANEL TESTS
// ------------------------------------------------------------
//
// What is pinned here:
// - the list ladder INCLUDING the quiet window (loading with the
//   indicator hidden renders an intentionally empty region)
// - selection semantics: row click selects, the checkbox toggles
//   batch selection WITHOUT selecting (stopPropagation contract)
// - header navigation: back button and breadcrumb return to the
//   projects panel; back also drops the item selection
// - the detail column: keyed-draft hydration, key-forced remount
//   on selection change, trim-on-save, validation
// - the create form draft doctrine (hydrate / write-through /
//   re-sync after the workflow)
// - the two-page row menu: root actions, in-place morph to the
//   move picker, target resolution, confirm-gated delete
// - build-context count and dispatch
// - scroll doctrine: restored from module state after render,
//   captured by scrolling
//
// Harness note: the REAL state modules are used — only the
// controller is mocked. requestRender mirrors production
// (renderUi → root.render) by re-rendering the same element.
// ------------------------------------------------------------
import type { ChatBridge } from "../../core/types";
import type { ReactNode } from "react";
import { answerOpenConfirm } from "../../shared/confirmDialog";
import { endTrim } from "./itemsTrimState";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { Item } from "../../../models/item";
import type { Project } from "../../../models/project";
import type { ItemsController } from "./itemsController";
import { ItemsPanel } from "./ItemsPanel";
import { getActivePanel, resetState } from "../../core/floatingUiState";
import {
  getSelectedItemId,
  resetSessionState,
  setSelectedItemId,
  setSelectedProjectId,
} from "../../core/sessionState";
import {
  resetItemsState,
  setItems,
  setItemsError,
  setItemsListScrollTop,
  getItemsListScrollTop,
  setItemsLoading,
  setItemsLoadingIndicatorVisible,
} from "./itemsState";
import {
  clearCreateItemDraft,
  getCreateItemTitleDraft,
  getCreateItemContentDraft,
  resetItemsDraftState,
  setCreateItemTitleDraft,
  setItemDetailTitleDraft,
} from "./itemsDraftState";
import { resetItemsMenuState } from "./itemsMenuState";
import { clearItemSelection, toggleItemSelection } from "./itemSelectionState";

const PROJECTS: Project[] = [
  { id: "p1", name: "Alpha", createdAt: 1 },
  { id: "p2", name: "Beta", createdAt: 2 },
];

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: "i1",
    projectId: "p1",
    type: "note",
    title: "First note",
    content: "Body text",
    createdAt: 1,
    meta: { createdFrom: "manual" },
    ...overrides,
  };
}

function createItemsControllerMock() {
  return {
    load: vi.fn().mockResolvedValue(undefined),
    selectItem: vi.fn(),
    closeItem: vi.fn(),
    setSelection: vi.fn(),
    deleteSelected: vi.fn(),
    moveSelected: vi.fn(),
    pinSelected: vi.fn(),
    toggleSelection: vi.fn(),
    clearSelection: vi.fn(),
    create: vi.fn().mockResolvedValue(undefined),
    updateItem: vi.fn().mockResolvedValue(undefined),
    moveItem: vi.fn().mockResolvedValue(undefined),
    setPinned: vi.fn().mockResolvedValue(undefined),
    splitConversation: vi.fn().mockResolvedValue(undefined),
    deleteItem: vi.fn().mockResolvedValue(undefined),
  } satisfies ItemsController;
}

// Renders the panel with a requestRender that re-renders the
// same element — the harness twin of renderUi → root.render.
// Returned so tests can flush module-state changes they made
// directly (the production equivalent is any renderUi pass).
function setup(
  itemsController: ItemsController = createItemsControllerMock(),
  chat: ChatBridge | null = null,
  packBar?: ReactNode,
) {
  const notify = vi.fn();
  const resolveProjectName = (projectId: string): string =>
    PROJECTS.find((project) => project.id === projectId)?.name ??
    "Untitled project";
  const props = {
    itemsController,
    projects: PROJECTS,
    projectName: "Alpha",
    notify,
    resolveProjectName,
    hasActiveInlineEdit: () => false,
    requestRender: () => {},
    chat,
    packBar,
  };
  let view: ReturnType<typeof render> | null = null;
  const requestRender = (): void => {
    view?.rerender(<ItemsPanel {...props} requestRender={requestRender} />);
  };
  view = render(<ItemsPanel {...props} requestRender={requestRender} />);
  return { itemsController, notify, view, requestRender };
}

// v0.13: our confirm dialog (plain DOM, in the body in tests).
const dialogText = () => document.querySelector(".aiw-confirm")?.textContent ?? "";
async function answer(label: string): Promise<void> {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>(".aiw-confirm button")).find(
    (b) => b.textContent === label,
  );
  if (!button) throw new Error(`no "${label}" in the dialog`);
  fireEvent.click(button);
  await act(async () => {});
}

describe("ItemsPanel", () => {
  afterEach(() => {
    answerOpenConfirm(false);
    cleanup();
    vi.restoreAllMocks();
    resetItemsState();
    resetItemsDraftState();
    resetItemsMenuState();
    clearItemSelection();
    resetSessionState();
    resetState();
    endTrim();
  });

  it("shows the scope placeholder and a muted breadcrumb without a selected project", () => {
    const { view } = setup();
    expect(screen.getByText("Select a project to view items")).not.toBeNull();
    const contextEl = screen.getByText("Select a project");
    expect(contextEl.classList.contains("aiw-panel-context--muted")).toBe(true);
    // Early return: no split layout, no create form, no context bar.
    expect(view.container.querySelector(".aiw-items-layout")).toBeNull();
    expect(view.container.querySelector(".aiw-build-context")).toBeNull();
  });

  it("keeps the quiet window empty, then shows the delayed indicator", () => {
    setSelectedProjectId("p1");
    setItemsLoading(true);
    const { requestRender } = setup();
    // Quiet window: loading, but not long enough to show it.
    expect(screen.queryByText("Loading items...")).toBeNull();
    expect(screen.queryByText("No items yet")).toBeNull();

    setItemsLoadingIndicatorVisible(true);
    act(() => requestRender());
    expect(screen.getByText("Loading items...")).not.toBeNull();
  });

  it("shows the error state when the load failed", () => {
    setSelectedProjectId("p1");
    setItemsError("Storage failed");
    setup();
    expect(screen.getByText("Storage failed")).not.toBeNull();
  });

  it("shows the empty state when the project has no items", () => {
    setSelectedProjectId("p1");
    setup();
    expect(screen.getByText("No items yet")).not.toBeNull();
  });

  it("renders rows with type glyphs and the untitled fallback", () => {
    setSelectedProjectId("p1");
    setItems([
      makeItem({ id: "i1", title: "First note", type: "note" }),
      makeItem({ id: "i2", title: "   ", type: "snippet" }),
    ]);
    const { view } = setup();
    expect(view.container.querySelectorAll(".aiw-item-row")).toHaveLength(2);
    expect(view.container.querySelector(".aiw-item-type--note")).not.toBeNull();
    const untitledEl = screen.getByText("Untitled");
    expect(untitledEl.classList.contains("aiw-item-text--untitled")).toBe(true);
  });

  it("clicking a row selects the item", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const { itemsController } = setup();
    fireEvent.click(screen.getByText("First note"));
    expect(itemsController.selectItem).toHaveBeenCalledWith("i1");
  });

  it("the checkbox toggles batch selection without selecting the item", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const { itemsController, view } = setup();
    const checkbox = view.container.querySelector(".aiw-item-row .aiw-item-select");
    if (!(checkbox instanceof HTMLInputElement)) throw new Error("no checkbox");
    fireEvent.click(checkbox);
    expect(itemsController.toggleSelection).toHaveBeenCalledWith("i1", false);
    expect(itemsController.selectItem).not.toHaveBeenCalled();
  });

  it("the back button returns to projects and drops the item selection", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(getActivePanel()).toBe("projects");
    expect(getSelectedItemId()).toBeNull();
  });

  it("the breadcrumb returns to projects and keeps the item selection", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    setup();
    fireEvent.click(screen.getByText("Alpha"));
    expect(getActivePanel()).toBe("projects");
    expect(getSelectedItemId()).toBe("i1");
  });

  it("shows the detail placeholder when no item is selected", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    setup();
    expect(screen.getByText("Select an item")).not.toBeNull();
  });

  it("hydrates the detail form with drafts winning over stored values", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    setItemDetailTitleDraft("i1", "Half-edited title");
    const { view } = setup();
    const titleInput = view.container.querySelector(".aiw-item-detail-title");
    const contentInput = view.container.querySelector(
      ".aiw-item-detail-content",
    );
    if (!(titleInput instanceof HTMLInputElement)) throw new Error("no title");
    if (!(contentInput instanceof HTMLTextAreaElement))
      throw new Error("no content");
    expect(titleInput.value).toBe("Half-edited title"); // draft wins
    expect(contentInput.value).toBe("Body text"); // stored fallback
  });

  it("remounts the detail form when the selected item changes (key contract)", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([
      makeItem({ id: "i1", title: "First note" }),
      makeItem({ id: "i2", title: "Second note", content: "Other body" }),
    ]);
    const { view, requestRender } = setup();
    const firstInput = view.container.querySelector(".aiw-item-detail-title");
    if (!(firstInput instanceof HTMLInputElement)) throw new Error("no input");
    // Unsynced local typing that must NOT leak into the next item.
    fireEvent.change(firstInput, { target: { value: "typed but unsaved" } });

    setSelectedItemId("i2");
    act(() => requestRender());

    const secondInput = view.container.querySelector(".aiw-item-detail-title");
    if (!(secondInput instanceof HTMLInputElement)) throw new Error("no input");
    expect(secondInput.value).toBe("Second note");
  });

  it("Save trims the title and calls updateItem", async () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    const { itemsController, view } = setup();
    const titleInput = view.container.querySelector(".aiw-item-detail-title");
    if (!(titleInput instanceof HTMLInputElement)) throw new Error("no title");
    fireEvent.change(titleInput, { target: { value: "  Renamed  " } });
    fireEvent.click(screen.getByText("Save"));
    await act(async () => {});
    expect(itemsController.updateItem).toHaveBeenCalledWith(
      "i1",
      "Renamed",
      "Body text",
    );
  });

  it("Save rejects an all-empty form with a toast and no call", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    const { itemsController, notify, view } = setup();
    const titleInput = view.container.querySelector(".aiw-item-detail-title");
    const contentInput = view.container.querySelector(
      ".aiw-item-detail-content",
    );
    if (!(titleInput instanceof HTMLInputElement)) throw new Error("no title");
    if (!(contentInput instanceof HTMLTextAreaElement))
      throw new Error("no content");
    fireEvent.change(titleInput, { target: { value: "   " } });
    fireEvent.change(contentInput, { target: { value: "  " } });
    fireEvent.click(screen.getByText("Save"));
    expect(notify).toHaveBeenCalledWith("Add a title or some content");
    expect(itemsController.updateItem).not.toHaveBeenCalled();
  });

  it("creates from the form, writes drafts through, and re-syncs after success", async () => {
    setSelectedProjectId("p1");
    const itemsController = createItemsControllerMock();
    // Mirror the real controller's success side effect: the draft
    // is cleared, and the re-sync contract depends on it.
    itemsController.create = vi.fn(async () => {
      clearCreateItemDraft();
    });
    setup(itemsController);
    const titleInput = screen.getByPlaceholderText<HTMLInputElement>("Title");
    const contentInput =
      screen.getByPlaceholderText<HTMLTextAreaElement>("Content");

    fireEvent.change(titleInput, { target: { value: "  New item  " } });
    fireEvent.change(contentInput, { target: { value: "Some content" } });
    expect(getCreateItemTitleDraft()).toBe("  New item  ");
    expect(getCreateItemContentDraft()).toBe("Some content");

    fireEvent.click(screen.getByText("Add"));
    expect(itemsController.create).toHaveBeenCalledWith(
      "p1",
      "New item",
      "Some content",
    );
    await act(async () => {});
    expect(titleInput.value).toBe("");
    expect(contentInput.value).toBe("");
  });

  it("rejects an all-empty create with a toast and no call", () => {
    setSelectedProjectId("p1");
    const { itemsController, notify } = setup();
    fireEvent.click(screen.getByText("Add"));
    expect(notify).toHaveBeenCalledWith("Add a title or some content");
    expect(itemsController.create).not.toHaveBeenCalled();
  });

  it("morphs the row menu to the move picker and dispatches the move", async () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const { itemsController, view } = setup();

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getByText("Move to…")).not.toBeNull();
    expect(screen.getByText("Delete")).not.toBeNull();

    fireEvent.click(screen.getByText("Move to…"));
    // In-place morph: the menu is open on its picker page, and the
    // current project is excluded from the targets.
    expect(
      view.container.querySelector(".aiw-row-menu--picker"),
    ).not.toBeNull();
    expect(
      screen.queryByText("Alpha", {
        selector: "button.aiw-item-menu-move-target",
      }),
    ).toBeNull();

    fireEvent.click(screen.getByText("Beta"));
    await act(async () => {});
    expect(itemsController.moveItem).toHaveBeenCalledWith("i1", "p2", "Beta");
    expect(view.container.querySelector(".aiw-row-menu")).toBeNull();
  });

  it("gates delete behind the confirm and closes the menu either way", async () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const { itemsController, view } = setup();

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByText("Delete"));
    // The menu closes first; then our dialog asks (v0.13: not the
    // browser's confirm).
    expect(view.container.querySelector(".aiw-row-menu")).toBeNull();
    expect(dialogText()).toContain("Delete this item?");
    await answer("Cancel");
    expect(itemsController.deleteItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByText("Delete"));
    await answer("Delete");
    expect(itemsController.deleteItem).toHaveBeenCalledWith("i1", "p1");
  });

  it("shows the pack bar it is given at the bottom of the window (v0.13)", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const { view } = setup(undefined, null, <div className="pack-bar-probe" />);
    const panel = view.container.querySelector(".aiw-floating-panel")!;
    expect(panel.querySelector(":scope > .pack-bar-probe")).not.toBeNull();
    expect(screen.queryByText(/Context pack \(/)).toBeNull();
  });

  it("restores the list scroll position from state and captures scrolling", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    setItemsListScrollTop(120);
    const { view } = setup();
    const scrollEl = view.container.querySelector(".aiw-items-list-scroll");
    if (!(scrollEl instanceof HTMLElement)) throw new Error("no scroll el");
    expect(scrollEl.scrollTop).toBe(120);

    fireEvent.scroll(scrollEl, { target: { scrollTop: 300 } });
    expect(getItemsListScrollTop()).toBe(300);
  });

  // ------------------------------------------------------------
  // CHAT ACTIONS (v0.10)
  // ------------------------------------------------------------

  function createChatMock(canSave = true) {
    return {
      siteLabel: "Claude",
      canSaveConversation: () => canSave,
      saveConversation: vi.fn().mockResolvedValue(undefined),
      insert: vi.fn().mockResolvedValue("inserted"),
    } satisfies ChatBridge;
  }

  it("shows no chat actions on pages without a chat adapter", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    setup();
    expect(screen.queryByText("Save this chat")).toBeNull();
    expect(screen.queryByText("Insert into chat")).toBeNull();
  });

  it("Save this chat saves the conversation", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const chat = createChatMock();
    setup(undefined, chat);
    fireEvent.click(screen.getByText("Save this chat"));
    expect(chat.saveConversation).toHaveBeenCalledOnce();
  });

  it("hides Save this chat when there is no conversation on the page", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    setup(undefined, createChatMock(false));
    expect(screen.queryByText("Save this chat")).toBeNull();
  });

  it("Insert into chat inserts the text shown, unsaved edits included", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    const chat = createChatMock();
    const { view } = setup(undefined, chat);
    const content = view.container.querySelector(".aiw-item-detail-content");
    if (!(content instanceof HTMLTextAreaElement)) throw new Error("no content");
    fireEvent.change(content, { target: { value: "Edited, not saved" } });
    fireEvent.click(screen.getByText("Insert into chat"));
    expect(chat.insert).toHaveBeenCalledWith("Edited, not saved");
  });

  // ------------------------------------------------------------
  // PINNING (v0.11)
  // ------------------------------------------------------------

  it("pins from the row menu, and counts pinned rows in the pack", async () => {
    setSelectedProjectId("p1");
    setItems([makeItem(), { ...makeItem(), id: "i2", title: "Pinned one", pinned: true }]);
    const { itemsController, view } = setup();

    const rows = view.container.querySelectorAll(".aiw-item-row");
    // v0.13: the box is selection only; a pinned item isn't locked.
    const pinnedBox = rows[1].querySelector(".aiw-item-select") as HTMLInputElement;
    expect(pinnedBox.checked).toBe(false);
    expect(pinnedBox.disabled).toBe(false);
    expect(rows[1].querySelector(".aiw-item-pin")).not.toBeNull();
    expect(rows[0].querySelector(".aiw-item-pin")).toBeNull();

    fireEvent.click(rows[0].querySelector(".aiw-row-menu-trigger")!);
    fireEvent.click(screen.getByText("Pin to context pack"));
    await act(async () => {});
    expect(itemsController.setPinned).toHaveBeenCalledWith("i1", true);
  });

  it("offers Unpin for a pinned item", async () => {
    setSelectedProjectId("p1");
    setItems([{ ...makeItem(), pinned: true }]);
    const { itemsController, view } = setup();
    fireEvent.click(view.container.querySelector(".aiw-row-menu-trigger")!);
    fireEvent.click(screen.getByText("Unpin"));
    await act(async () => {});
    expect(itemsController.setPinned).toHaveBeenCalledWith("i1", false);
  });

  // ------------------------------------------------------------
  // CONVERSATION SPLIT / TRIM (v0.12)
  // ------------------------------------------------------------

  const TRANSCRIPT = [
    "# Sorting",
    "",
    "Saved from Claude · https://claude.ai/chat/x",
    "",
    "**You:**",
    "",
    "Question one",
    "",
    "**Claude:**",
    "",
    "Answer one",
    "",
    "**You:**",
    "",
    "Question two",
  ].join("\n");

  function selectConversation() {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([{ ...makeItem(), type: "conversation", content: TRANSCRIPT }]);
  }

  it("offers Split and Trim only for saved conversations", () => {
    setSelectedProjectId("p1");
    setSelectedItemId("i1");
    setItems([makeItem()]);
    setup();
    expect(screen.queryByText("Split into items")).toBeNull();
    cleanup();

    selectConversation();
    setup();
    expect(screen.getByText("Split into items")).toBeTruthy();
    expect(screen.getByText("Trim…")).toBeTruthy();
  });

  it("asks first, then splits what the field shows", async () => {
    selectConversation();
    const { itemsController } = setup();
    fireEvent.click(screen.getByText("Split into items"));
    expect(dialogText()).toContain("Split into 3 items?");
    await answer("Split");
    expect(itemsController.splitConversation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "i1" }),
      TRANSCRIPT,
    );
  });

  it("doesn't split when the confirmation is cancelled", async () => {
    selectConversation();
    const { itemsController } = setup();
    fireEvent.click(screen.getByText("Split into items"));
    await answer("Cancel");
    expect(itemsController.splitConversation).not.toHaveBeenCalled();
  });

  it("trims: remove messages, then save the shorter transcript", async () => {
    selectConversation();
    const { itemsController, view } = setup();
    fireEvent.click(screen.getByText("Trim…"));

    const rows = view.container.querySelectorAll(".aiw-trim-row");
    expect(rows).toHaveLength(3);
    fireEvent.click(rows[2].querySelector(".aiw-trim-toggle")!);
    expect(view.container.querySelectorAll(".aiw-trim-row--removed")).toHaveLength(1);

    fireEvent.click(screen.getByText(/Save trimmed \(2 of 3 messages\)/));
    await act(async () => {});
    expect(itemsController.updateItem).toHaveBeenCalledWith(
      "i1",
      expect.any(String),
      TRANSCRIPT.split("\n\n**You:**\n\nQuestion two")[0],
    );
    expect(view.container.querySelector(".aiw-trim-list")).toBeNull();
  });

  it("Cancel leaves trim mode without saving", () => {
    selectConversation();
    const { itemsController, view } = setup();
    fireEvent.click(screen.getByText("Trim…"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(view.container.querySelector(".aiw-trim-list")).toBeNull();
    expect(itemsController.updateItem).not.toHaveBeenCalled();
  });

  it("submits the create form with Enter in the title field", async () => {
    setSelectedProjectId("p1");
    const { itemsController } = setup();
    const titleInput = screen.getByPlaceholderText<HTMLInputElement>("Title");
    fireEvent.change(titleInput, { target: { value: "Quick add" } });
    fireEvent.keyDown(titleInput, { key: "Enter" });
    await act(async () => {});
    expect(itemsController.create).toHaveBeenCalledWith("p1", "Quick add", "");
  });

  // ------------------------------------------------------------
  // v0.13: the selection bar
  // ------------------------------------------------------------

  it("shift-click on a box asks for a range", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const { itemsController, view } = setup();
    fireEvent.click(view.container.querySelector(".aiw-item-row .aiw-item-select")!, {
      shiftKey: true,
    });
    expect(itemsController.toggleSelection).toHaveBeenCalledWith("i1", true);
  });

  it("counts the items and selects all from the bar", () => {
    setSelectedProjectId("p1");
    setItems([makeItem({ id: "i1" }), makeItem({ id: "i2", title: "Two" })]);
    const { itemsController } = setup();
    expect(screen.getByText("2 items")).toBeTruthy();
    expect(screen.queryByText("Build context")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect(itemsController.setSelection).toHaveBeenCalledWith(["i1", "i2"]);
  });

  it("with a selection, offers Move, Pin, Delete and Clear", () => {
    setSelectedProjectId("p1");
    setItems([makeItem({ id: "i1" }), makeItem({ id: "i2", title: "Two" })]);
    toggleItemSelection("i1");
    const { itemsController } = setup();
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(
      (screen.getByRole("checkbox", { name: "Select all" }) as HTMLInputElement).indeterminate,
    ).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Pin to context pack" }));
    expect(itemsController.pinSelected).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Move to…" }));
    fireEvent.click(screen.getByText("Beta"));
    expect(itemsController.moveSelected).toHaveBeenCalledWith("p2", "Beta");

    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(itemsController.setSelection).toHaveBeenCalledWith([]);
    expect(screen.queryByText("Build context")).toBeNull();
  });

  it("offers Unpin when every selected item is pinned", () => {
    setSelectedProjectId("p1");
    setItems([{ ...makeItem({ id: "i1" }), pinned: true }]);
    toggleItemSelection("i1");
    const { itemsController } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Unpin" }));
    expect(itemsController.pinSelected).toHaveBeenCalledWith(false);
  });

  it("deletes the selection only after confirming", async () => {
    setSelectedProjectId("p1");
    setItems([makeItem({ id: "i1" }), makeItem({ id: "i2", title: "Two" })]);
    toggleItemSelection("i1");
    toggleItemSelection("i2");
    const { itemsController } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(dialogText()).toContain("Delete 2 items?");
    await answer("Cancel");
    expect(itemsController.deleteSelected).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await answer("Delete");
    expect(itemsController.deleteSelected).toHaveBeenCalledOnce();
  });

  it("shows the project switcher in the header and switches project (v0.13)", () => {
    setSelectedProjectId("p1");
    setItems([makeItem()]);
    const onSwitchProject = vi.fn();
    const props = {
      itemsController: createItemsControllerMock(),
      projects: PROJECTS,
      projectName: "Alpha",
      notify: vi.fn(),
      resolveProjectName: () => "Alpha",
      hasActiveInlineEdit: () => false,
      requestRender: () => {},
      chat: null,
      onSwitchProject,
    };
    render(<ItemsPanel {...props} />);
    expect(screen.getByRole("heading", { name: "Items" })).toBeTruthy(); // still the heading
    fireEvent.click(screen.getByRole("button", { name: /Alpha/ }));
    fireEvent.click(screen.getByRole("option", { name: "Beta" }));
    expect(onSwitchProject).toHaveBeenCalledWith("p2");
  });

  // Owner's report (v0.13 review): the bar's Move menu stayed open on
  // outside clicks, and came back after deselecting and re-selecting.
  it("closes the Move menu on a click elsewhere, and doesn't bring it back", () => {
    setSelectedProjectId("p1");
    setItems([makeItem({ id: "i1" })]);
    toggleItemSelection("i1");
    const { requestRender } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Move to…" }));
    expect(screen.getByText("Beta")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText("Beta")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Move to…" }));
    toggleItemSelection("i1"); // deselect: the actions go away
    act(() => requestRender());
    toggleItemSelection("i1"); // select again
    act(() => requestRender());
    expect(screen.queryByText("Beta")).toBeNull();
  });
});
