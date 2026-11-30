// src/ui/features/items/itemsController.ts
// ------------------------------------------------------------
// ITEMS CONTROLLER (FEATURE ORCHESTRATOR)
// ------------------------------------------------------------
//
// Responsibility:
//
// - orchestrate items feature lifecycle
// - coordinate async items loading workflows
// - synchronize selected project → items runtime state
// - trigger UI refresh cycles after state changes
//
// IMPORTANT ARCHITECTURE RULES:
//
// - NO DOM access
// - NO rendering logic
// - NO IndexedDB implementation logic
// - NO repository implementation details
// - NO direct UI ownership
//
// This layer ONLY coordinates systems.
//
// Data flow:
//
// selectedProjectId
//        ↓
// itemsController.load(projectId)
//        ↓
// loadItems()
//        ↓
// itemsState
//        ↓
// renderer re-reads state
// ------------------------------------------------------------

import type { Item, ItemType } from "../../../models/item";
import {
  setItemsLoading,
  setItemsLoadingIndicatorVisible,
  setItemsListScrollTop,
} from "./itemsState";
import { loadItems } from "./loadItems";
import { resetItemsMenuState } from "./itemsMenuState";
import {
  createItem,
  deleteItem as storageDeleteItem,
  moveItemToProject as storageMoveItem,
  setItemPinned as storageSetItemPinned,
  updateItem as storageUpdateItem,
  deleteItems as storageDeleteItems,
  moveItems as storageMoveItems,
  setItemsPinned as storageSetItemsPinned,
} from "../../../storage";
import {
  getSelectedItemId,
  getSelectedProjectId,
  setSelectedItemId,
} from "../../core/sessionState";
import { toErrorMessage } from "../../shared/toErrorMessage";
import {
  clearItemSelection,
  getSelectedItemIds,
  pruneItemSelection,
  selectItemRange,
  setItemSelection,
  toggleItemSelection,
} from "./itemSelectionState";
import { getItems } from "./itemsState";
import { clearCreateItemDraft, clearItemDetailDraft } from "./itemsDraftState";
import { parseTranscript } from "../../shared/transcript";
import { titleFrom } from "../../../sites/text";


// ------------------------------------------------------------
// CONSTANTS
// ------------------------------------------------------------

/*
  Waits below ~100-200ms read as "instant" — an indicator shown
  inside that window is perceived as flicker, not feedback.
*/
const LOADING_INDICATOR_DELAY_MS = 150;

// ------------------------------------------------------------
// DEPENDENCIES
// ------------------------------------------------------------

type ItemsControllerDependencies = {
  onStateChange: () => void;
  notify: (message: string) => void;
  /** v0.13: awaited before deleting 2+ items; false = don't delete. */
  beforeBulkDelete?: () => Promise<boolean>;
};

// ------------------------------------------------------------
// PUBLIC CONTROLLER API
// ------------------------------------------------------------

export type ItemsController = {
  load: (projectId: string) => Promise<void>;
  selectItem: (itemId: string) => void;
  /** Close the open item (narrow window: back to the list). */
  closeItem: () => void;
  /** Toggle one item; with `range` (shift-click), select from the anchor. */
  toggleSelection: (itemId: string, range?: boolean) => void;
  /** Select every listed item, or none. */
  setSelection: (itemIds: string[]) => void;
  clearSelection: () => void;
  // v0.13 selection bar
  deleteSelected: () => Promise<void>;
  moveSelected: (targetProjectId: string, targetProjectName: string) => Promise<void>;
  pinSelected: (pinned: boolean) => Promise<void>;
  create: (
    projectId: string,
    title: string,
    content: string,
    type?: ItemType,
  ) => Promise<void>;
  updateItem: (
    itemId: string,
    title?: string,
    content?: string,
  ) => Promise<void>;
  /**
   * Split a saved conversation into one snippet per message, in the
   * same project (v0.12). The conversation itself is kept.
   */
  splitConversation: (item: Item, transcriptText: string) => Promise<void>;
  /** Pin (always in the context pack) or unpin an item. */
  setPinned: (itemId: string, pinned: boolean) => Promise<void>;
  moveItem: (
    itemId: string,
    targetProjectId: string,
    targetProjectName: string,
  ) => Promise<void>;
  deleteItem: (itemId: string, projectId: string) => Promise<void>;
};

// ------------------------------------------------------------
// CONTROLLER FACTORY
// ------------------------------------------------------------

export function createItemsController(
  dependencies: ItemsControllerDependencies,
): ItemsController {
  const { onStateChange, notify } = dependencies;

  // ----------------------------------------------------------
  // LOAD ITEMS WORKFLOW
  // ----------------------------------------------------------

  async function load(projectId: string): Promise<void> {
    setItemsLoading(true);

    /*
      Project-scope load = a brand-new list, so the captured scroll
      position (which belongs to the previous project's list) starts
      over at the top. Post-mutation reloads (create / save / move /
      delete) call loadItems() directly and keep the position.
    */
    setItemsListScrollTop(0);

    /*
    Same rule as the scroll position: an open row menu belongs
    to the previous project's list, so it must not survive into
    the new one.
    */
    resetItemsMenuState();

    onStateChange();

    /*
    Delayed indicator: reveal "Loading..." only if the load is
    still running after the delay. Fast IndexedDB reads finish
    first and cancel the timer, so no loading frame ever renders
    — the flash was the frame, not the wait.
  */
    const indicatorTimer = window.setTimeout(() => {
      setItemsLoadingIndicatorVisible(true);
      onStateChange();
    }, LOADING_INDICATOR_DELAY_MS);

    try {
      /*
        Execute async loading workflow.

        loadItems() is responsible for:
        - loading state mutation
        - error state mutation
        - items state mutation
      */
      await loadItems(projectId);
    } finally {
      /*
        Cancel + hide unconditionally so the indicator can never
        outlive its load. finally() guarantees this cleanup and
        the final render even if loading fails internally, so the
        UI always shows the real outcome.
      */
      window.clearTimeout(indicatorTimer);
      setItemsLoadingIndicatorVisible(false);

      onStateChange();
    }
  }

  // ----------------------------------------------------------
  // SELECT ITEM WORKFLOW
  //
  // Swaps the detail column's subject in place - selection is
  // no longer panel navigation (the standalone itemDetail panel
  // retired with the v0.4 master-detail layout).
  // ----------------------------------------------------------

  function selectItem(itemId: string): void {
    setSelectedItemId(itemId);

    onStateChange();
  }

  function closeItem(): void {
    setSelectedItemId(null);
    onStateChange();
  }

  // ----------------------------------------------------------
  // TOGGLE ITEM SELECTION WORKFLOW
  // ----------------------------------------------------------

  function toggleSelection(itemId: string, range = false): void {
    if (range) {
      selectItemRange(
        itemId,
        getItems().map((item) => item.id),
      );
    } else {
      toggleItemSelection(itemId);
    }

    onStateChange();
  }

  function setSelection(itemIds: string[]): void {
    setItemSelection(itemIds);
    onStateChange();
  }

  // ----------------------------------------------------------
  // SELECTION BAR WORKFLOWS (v0.13)
  // ----------------------------------------------------------
  // One storage call each (one transaction, one mutation), then one
  // reload. The panel confirms a delete before calling.

  async function afterBulkEdit(projectId: string): Promise<void> {
    await loadItems(projectId);
    pruneItemSelection(getItems().map((item) => item.id));
    const open = getSelectedItemId();
    if (open !== null && !getItems().some((item) => item.id === open)) {
      setSelectedItemId(null);
    }
    onStateChange();
  }

  const plural = (n: number) => (n === 1 ? "1 item" : `${n} items`);

  async function deleteSelected(): Promise<void> {
    const projectId = getSelectedProjectId();
    const ids = getSelectedItemIds();
    if (projectId === null || ids.length === 0) return;

    // A safety copy first when deleting several at once; if it can't
    // be made, nothing is deleted.
    if (ids.length >= 2 && dependencies.beforeBulkDelete) {
      const safe = await dependencies.beforeBulkDelete();
      if (!safe) {
        notify("Couldn't make a safety copy, so nothing was deleted.");
        return;
      }
    }

    try {
      await storageDeleteItems(ids);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't delete the items."));
      return;
    }
    for (const id of ids) clearItemDetailDraft(id);
    notify(`Deleted ${plural(ids.length)}`);
    await afterBulkEdit(projectId);
  }

  async function moveSelected(targetProjectId: string, targetProjectName: string): Promise<void> {
    const projectId = getSelectedProjectId();
    const ids = getSelectedItemIds();
    if (projectId === null || ids.length === 0) return;
    try {
      await storageMoveItems(ids, targetProjectId);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't move the items."));
      return;
    }
    notify(`Moved ${plural(ids.length)} to ${targetProjectName}`);
    await afterBulkEdit(projectId);
  }

  async function pinSelected(pinned: boolean): Promise<void> {
    const projectId = getSelectedProjectId();
    const ids = getSelectedItemIds();
    if (projectId === null || ids.length === 0) return;
    try {
      await storageSetItemsPinned(ids, pinned);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't change the pins."));
      return;
    }
    notify(pinned ? `Pinned ${plural(ids.length)}` : `Unpinned ${plural(ids.length)}`);
    await afterBulkEdit(projectId);
  }

  // ----------------------------------------------------------
  // CLEAR ITEM SELECTION WORKFLOW
  // ----------------------------------------------------------

  function clearSelection(): void {
    clearItemSelection();
  }

  // ----------------------------------------------------------
  // CREATE ITEM WORKFLOW
  // ----------------------------------------------------------

  async function create(
    projectId: string,
    title: string,
    content: string,
    type: ItemType = "note",
  ): Promise<void> {
    try {
      await createItem(projectId, type, title, content, {
        createdFrom: "manual",
      });
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't create item."));
      return;
    }

    // Success: the draft's job is done. On failure (catch above)
    // the draft is deliberately kept so the user can retry.
    clearCreateItemDraft();

    await loadItems(projectId);
    onStateChange();
  }

  // ----------------------------------------------------------
  // UPDATE ITEM WORKFLOW
  // ----------------------------------------------------------

  async function updateItem(
    itemId: string,
    title?: string,
    content?: string,
  ): Promise<void> {
    const selectedProjectId = getSelectedProjectId();
    if (selectedProjectId === null) {
      return;
    }
    const partialUpdate: Partial<Item> = {};
    if (title !== undefined) partialUpdate.title = title;
    if (content !== undefined) partialUpdate.content = content;
    try {
      await storageUpdateItem(itemId, partialUpdate);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't save item."));
      return;
    }

    clearItemDetailDraft(itemId);

    await loadItems(selectedProjectId);
    onStateChange();
  }

  // ----------------------------------------------------------
  // MOVE ITEM WORKFLOW
  //
  // Exit path: stay in the source project. The item just left
  // the currently-selected project, so the detail column's
  // subject is gone from the items snapshot - drop the item
  // selection (the detail column falls back to its empty state);
  // the list reloads without the moved item and the toast says
  // where it went. Unsaved detail drafts are keyed by item
  // id and deliberately survive the move (same typed-text
  // survival rule as re-renders): they wait for the user to
  // revisit the item in its new project.
  // ----------------------------------------------------------

  async function moveItem(
    itemId: string,
    targetProjectId: string,
    targetProjectName: string,
  ): Promise<void> {
    const selectedProjectId = getSelectedProjectId();
    if (selectedProjectId === null) {
      return;
    }

    try {
      await storageMoveItem(itemId, targetProjectId);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't move item."));
      return;
    }

    if (getSelectedItemId() === itemId) {
      setSelectedItemId(null);
    }

    notify(`Moved to ${targetProjectName}`);

    await loadItems(selectedProjectId);
    onStateChange();
  }

  // ----------------------------------------------------------
  // SPLIT CONVERSATION WORKFLOW (v0.12)
  //
  // Non-destructive by decision: every message becomes its own
  // snippet, carrying the conversation's provenance, and the
  // conversation item stays as it is.
  // ----------------------------------------------------------
  async function splitConversation(item: Item, transcriptText: string): Promise<void> {
    const selectedProjectId = getSelectedProjectId();
    if (selectedProjectId === null) return;

    const transcript = parseTranscript(transcriptText);
    const messages = transcript?.messages.filter((m) => m.body.trim()) ?? [];
    if (messages.length === 0) {
      notify("No messages found to split");
      return;
    }

    let created = 0;
    try {
      for (const message of messages) {
        await createItem(item.projectId, "snippet", titleFrom(message.body), message.body, {
          createdFrom: "message",
          site: item.meta.site,
          sourceUrl: item.meta.sourceUrl,
          sourceTitle: item.meta.sourceTitle,
        });
        created += 1;
      }
    } catch (error) {
      notify(toErrorMessage(error, `Split stopped after ${created} items.`));
    }

    if (created === messages.length) {
      notify(`Split into ${created} items. The conversation is kept.`);
    }
    await loadItems(selectedProjectId);
    onStateChange();
  }

  // ----------------------------------------------------------
  // PIN WORKFLOW (v0.11)
  // ----------------------------------------------------------
  async function setPinned(itemId: string, pinned: boolean): Promise<void> {
    const selectedProjectId = getSelectedProjectId();
    if (selectedProjectId === null) return;

    try {
      await storageSetItemPinned(itemId, pinned);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't change the pin."));
      return;
    }

    notify(pinned ? "Pinned: always in this project's context pack" : "Unpinned");
    await loadItems(selectedProjectId);
    onStateChange();
  }


  // ----------------------------------------------------------
  // DELETE ITEM WORKFLOW
  // ----------------------------------------------------------

  async function deleteItem(itemId: string, projectId: string): Promise<void> {
    const selectedItemId = getSelectedItemId();
    try {
      await storageDeleteItem(itemId);
    } catch (error) {
      notify(toErrorMessage(error, "Couldn't delete item."));
      return;
    }

    // Deleted items must not leave orphaned drafts behind.
    clearItemDetailDraft(itemId);

    if (selectedItemId === itemId) {
      setSelectedItemId(null);
    }
    await loadItems(projectId);
    onStateChange();
  }

  // ----------------------------------------------------------
  // PUBLIC API
  // ----------------------------------------------------------

  return {
    load,
    selectItem,
    closeItem,
    toggleSelection,
    setSelection,
    clearSelection,
    deleteSelected,
    moveSelected,
    pinSelected,
    create,
    updateItem,
    moveItem,
    splitConversation,
    setPinned,
    deleteItem,
  };
}
