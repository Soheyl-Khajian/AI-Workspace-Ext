// src/ui/features/items/ItemsPanel.tsx
// ------------------------------------------------------------
// ITEMS PANEL (REACT)
// ------------------------------------------------------------
//
// Responsibility:
//
// - render the items floating panel as a master-detail split:
//   list column (rows + create form) beside the keyed detail
//   column
// - own the panel's event wiring (React onClick/onChange replace
//   the retired itemsHandlers delegation table)
// - navigate back to the projects panel (back button, breadcrumb)
//
// STATE SPLIT (a contract, not a convenience):
//
// - module state (items, loading/error, selection, menu, scroll,
//   session ids) is READ DIRECTLY on every render and never
//   mirrored: anything a controller or another module can write
//   would go stale in a mirror (moveItem drops selectedItemId,
//   reloadAfterImport resets everything)
// - ONLY the four text inputs hold local React state: hydrated
//   from the drafts, written through on every keystroke, and
//   re-synced from the modules after every await
//
// IMPORTANT:
//
// - projects/projectName arrive as PROPS computed by renderUi:
//   this feature must never import sibling projectsState
// - the scope decision (placeholder vs split, breadcrumb label)
//   keys off selectedProjectId — the same fact the items query
//   uses — NEVER off the derived projectName label
// - all business logic stays in itemsController; this component
//   only validates, dispatches, and re-syncs
// ------------------------------------------------------------

import { moveMenuFocus } from "../../shared/menuKeys";
import { useDismiss } from "../../shared/useDismiss";
import { confirmDialog } from "../../shared/confirmDialog";
import { Icon, type IconName } from "../../shared/icons";
import { ProjectSwitcher } from "./ProjectSwitcher";
import type { MouseEvent, ReactNode } from "react";
import type { Item, ItemType } from "../../../models/item";
import type { Project } from "../../../models/project";
import type { ItemMenuPage } from "./itemsMenuState";
import type { ItemsController } from "./itemsController";

import { useEffect, useRef, useState } from "react";
import type { ChatBridge } from "../../core/types";
import { formatTranscript, parseTranscript, type Transcript } from "../../shared/transcript";
import {
  endTrim,
  getTrimmingItemId,
  getTrimRemovedCount,
  isTrimRemoved,
  startTrim,
  toggleTrimRemoved,
} from "./itemsTrimState";
import { FloatingPanelShell } from "../../shared/FloatingPanelShell";
import { PanelState } from "../../shared/PanelState";
import { openPanel } from "../../core/floatingUiState";
import {
  getSelectedItemId,
  getSelectedProjectId,
  setSelectedItemId,
} from "../../core/sessionState";
import {
  getItems,
  getItemsError,
  getItemsListScrollTop,
  isItemsLoading,
  isItemsLoadingIndicatorVisible,
  setItemsListScrollTop,
} from "./itemsState";
import {
  getCreateItemContentDraft,
  getCreateItemTitleDraft,
  getItemDetailContentDraft,
  getItemDetailTitleDraft,
  setCreateItemContentDraft,
  setCreateItemTitleDraft,
  setItemDetailContentDraft,
  setItemDetailTitleDraft,
} from "./itemsDraftState";
import {
  closeItemMenu,
  getOpenItemMenu,
  openItemMenu,
  showItemMenuMovePicker,
} from "./itemsMenuState";
import { getSelectedItemIds, isItemSelected } from "./itemSelectionState";
// Pure function only (no pack state): what's in the pack and its size.

// ------------------------------------------------------------
// TYPE GLYPHS
//
// One icon per item type. Record<ItemType, IconName> keeps this
// map TOTAL: adding an item type refuses to compile until the
// new type gets an icon.
// ------------------------------------------------------------

const ITEM_TYPE_ICONS: Record<ItemType, IconName> = {
  note: "note",
  snippet: "snippet",
  task: "task",
  link: "link",
  conversation: "conversation",
};

// ------------------------------------------------------------
// PROPS
// ------------------------------------------------------------

type ItemsPanelProps = {
  itemsController: ItemsController;
  // Move-picker targets; a prop so this feature never imports
  // sibling projectsState (sibling decoupling rule).
  projects: Project[];
  // Label for the scoped breadcrumb; only meaningful while a
  // project is selected (see the scope note in the header).
  projectName: string | null;
  notify: (message: string) => void;
  resolveProjectName: (projectId: string) => string;
  hasActiveInlineEdit: () => boolean;
  requestRender: () => void;
  // Chat actions for this page (save the conversation, insert into
  // the prompt box); null where there is no chat site adapter.
  chat: ChatBridge | null;
  // v0.13: the live context pack bar, composed by ReactPanelHost
  // (the pack feature's component; this feature never imports it).
  packBar?: ReactNode;
  // v0.13: make another project current (the header switcher).
  onSwitchProject?: (projectId: string) => void;
  // v0.13: "New project…": the Projects panel, name field focused.
  onNewProject?: () => void;
};

type ItemRowProps = {
  item: Item;
  selected: boolean;
  checkboxChecked: boolean;
  // null = this row's menu is closed; otherwise the open page
  menuPage: ItemMenuPage | null;
  moveTargets: Project[];
  itemsController: ItemsController;
  resolveProjectName: (projectId: string) => string;
  hasActiveInlineEdit: () => boolean;
  requestRender: () => void;
};

type ItemDetailRegionProps = {
  item: Item;
  itemsController: ItemsController;
  notify: (message: string) => void;
  chat: ChatBridge | null;
  requestRender: () => void;
};

// ------------------------------------------------------------
// PANEL
// ------------------------------------------------------------

export function ItemsPanel({
  itemsController,
  projects,
  projectName,
  notify,
  resolveProjectName,
  hasActiveInlineEdit,
  requestRender,
  chat,
  packBar,
  onSwitchProject,
  onNewProject,
}: ItemsPanelProps) {
  // ----------------------------------------------------------
  // MODULE-STATE SNAPSHOT (read every render, never mirrored)
  // ----------------------------------------------------------

  const selectedProjectId = getSelectedProjectId();
  const selectedItemId = getSelectedItemId();
  const items = getItems();
  const loading = isItemsLoading();
  const loadingIndicatorVisible = isItemsLoadingIndicatorVisible();
  const error = getItemsError();
  const openMenu = getOpenItemMenu();

  // ----------------------------------------------------------
  // CREATE-FORM DRAFT MIRRORS (local echo, write-through)
  // ----------------------------------------------------------

  const [createTitle, setCreateTitle] = useState(
    () => getCreateItemTitleDraft() ?? "",
  );
  const [createContent, setCreateContent] = useState(
    () => getCreateItemContentDraft() ?? "",
  );

  // ----------------------------------------------------------
  // SCROLL DOCTRINE
  //
  // No deps array — DELIBERATE: runs after every commit,
  // mirroring vanilla's restore-after-every-render. onScroll
  // writes module state without re-rendering, so the restore can
  // never fight the user's hand. The ref is null while the
  // unscoped placeholder is showing; the guard covers it.
  // ----------------------------------------------------------

  const listScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listScrollRef.current;
    if (el !== null) el.scrollTop = getItemsListScrollTop();
  });

  // ----------------------------------------------------------
  // HEADER NAVIGATION
  // ----------------------------------------------------------

  function handleBackClick(): void {
    closeItemMenu();
    openPanel("projects");
    // Back leaves the item context entirely; the breadcrumb hop
    // below deliberately keeps the selection.
    setSelectedItemId(null);
    requestRender();
  }

  function handleBreadcrumbClick(): void {
    closeItemMenu();
    openPanel("projects");
    requestRender();
  }

  function handlePanelClick(): void {
    // Panel-wide menu dismissal: any click no child stopped
    // closes the open row menu (the shell forwards, nothing more).
    if (getOpenItemMenu() === null) return;
    closeItemMenu();
    requestRender();
  }

  // ----------------------------------------------------------
  // CREATE FORM
  // ----------------------------------------------------------

  function handleCreateTitleChange(value: string): void {
    setCreateTitle(value);
    setCreateItemTitleDraft(value);
  }

  function handleCreateContentChange(value: string): void {
    setCreateContent(value);
    setCreateItemContentDraft(value);
  }

  async function handleCreateSubmit(): Promise<void> {
    if (selectedProjectId === null) return;

    const trimmedTitle = createTitle.trim();
    if (trimmedTitle.length === 0 && createContent.trim().length === 0) {
      notify("Add a title or some content");
      return;
    }

    await itemsController.create(
      selectedProjectId,
      trimmedTitle,
      createContent,
    );

    // Re-sync from the module: create clears the drafts on
    // success ONLY, so a failed create leaves the user's text
    // exactly where it was.
    setCreateTitle(getCreateItemTitleDraft() ?? "");
    setCreateContent(getCreateItemContentDraft() ?? "");
  }

  // ----------------------------------------------------------
  // BODY
  // ----------------------------------------------------------

  let body: ReactNode;

  if (selectedProjectId === null) {
    // No selected project: no valid items query scope, no
    // meaningful split — a plain single-region placeholder.
    body = (
      <PanelState
        variant="placeholder"
        message="Select a project to view items"
      />
    );
  } else {
    // Move targets for the picker page: every project except the
    // one the listed items already live in.
    const moveTargets = projects.filter(
      (project) => project.id !== selectedProjectId,
    );

    // A missing match (nothing selected, or the selection was
    // deleted/moved away) renders the detail column's empty state.
    const detailItem = items.find(
      (candidate) => candidate.id === selectedItemId,
    );

    // List ladder. Quiet window first: loading, but the indicator
    // delay hasn't elapsed — render an intentionally empty region
    // so fast loads replace content with content, no flicker.
    let listRegion: ReactNode;
    if (loading) {
      listRegion = loadingIndicatorVisible ? (
        <PanelState variant="loading" message="Loading items..." />
      ) : null;
    } else if (error !== null) {
      listRegion = <PanelState variant="error" message={error} />;
    } else if (items.length === 0) {
      listRegion = <PanelState variant="empty" message="No items yet" />;
    } else {
      listRegion = (
        <div className="aiw-items-list">
          {items.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              selected={item.id === selectedItemId}
              checkboxChecked={isItemSelected(item.id)}
              menuPage={
                openMenu !== null && openMenu.itemId === item.id
                  ? openMenu.page
                  : null
              }
              moveTargets={moveTargets}
              itemsController={itemsController}
              resolveProjectName={resolveProjectName}
              hasActiveInlineEdit={hasActiveInlineEdit}
              requestRender={requestRender}
            />
          ))}
        </div>
      );
    }

    body = (
      <div
        className={
          detailItem !== undefined
            ? "aiw-items-layout aiw-items-layout--open"
            : "aiw-items-layout"
        }
      >
        <div className="aiw-items-list-col">
          {items.length > 0 && (
            <SelectionBar
              items={items}
              selectedIds={getSelectedItemIds()}
              moveTargets={moveTargets}
              itemsController={itemsController}
            />
          )}
          <div
            className="aiw-items-list-scroll"
            ref={listScrollRef}
            onScroll={(event) => {
              setItemsListScrollTop(event.currentTarget.scrollTop);
            }}
          >
            {listRegion}
          </div>

          {/* Create form: pinned below the scroll region as the
              list column's footer (NOT the shell footer — the
              split body owns its own columns). */}
          <div className="aiw-create-item-form">
            <input
              className="aiw-create-item-title"
              type="text"
              placeholder="Title"
              value={createTitle}
              onChange={(event) => handleCreateTitleChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                void handleCreateSubmit();
              }}
            />
            <textarea
              className="aiw-create-item-content"
              placeholder="Content"
              value={createContent}
              onChange={(event) =>
                handleCreateContentChange(event.target.value)
              }
            />
            <button
              type="button"
              className="aiw-create-item-submit"
              onClick={handleCreateSubmit}
            >
              Add
            </button>
          </div>
        </div>

        {/* key: switching items REBUILDS the detail component, so
            its draft-hydrating initializers re-run for the new
            item and unsaved local typing can never leak across. */}
        <div className="aiw-item-detail-col">
          {detailItem !== undefined && (
            // Shown only when the window is too narrow for the side-by-
            // side layout (items.css container query).
            <button
              type="button"
              className="aiw-item-detail-back"
              onClick={() => itemsController.closeItem()}
            >
              <Icon name="back" size={14} />
              All items
            </button>
          )}
          {detailItem !== undefined ? (
            <ItemDetailRegion
              key={detailItem.id}
              item={detailItem}
              itemsController={itemsController}
              notify={notify}
              chat={chat}
              requestRender={requestRender}
            />
          ) : (
            <PanelState variant="placeholder" message="Select an item" />
          )}
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------
  // SHELL
  //
  // Scope drives everything here: selectedProjectId is the fact,
  // projectName is only its label. Deriving muted from the label
  // would let a stale projectName unmute an unscoped panel.
  // ----------------------------------------------------------

  return (
    <FloatingPanelShell
      title="Items"
      context={
        selectedProjectId !== null && onSwitchProject
          ? undefined
          : selectedProjectId !== null
            ? { label: projectName ?? "Untitled project", muted: false }
            : { label: "Select a project", muted: true }
      }
      leading={
        selectedProjectId !== null && onSwitchProject ? (
          <ProjectSwitcher
            projects={projects}
            currentId={selectedProjectId}
            currentName={projectName ?? "Untitled project"}
            onSelect={(projectId) => {
              if (projectId === selectedProjectId) return;
              closeItemMenu();
              onSwitchProject(projectId);
            }}
            onNewProject={() => {
              closeItemMenu();
              (onNewProject ?? handleBreadcrumbClick)();
            }}
            onManage={handleBreadcrumbClick}
          />
        ) : undefined
      }
      onBackClick={handleBackClick}
      onContextClick={handleBreadcrumbClick}
      headerActions={
        selectedProjectId !== null ? (
          <div className="aiw-build-context-bar">
            {chat?.canSaveConversation() && (
              <button
                type="button"
                className="aiw-save-chat"
                title={`Save this ${chat.siteLabel} conversation into this project`}
                onClick={() => void chat.saveConversation()}
              >
                Save this chat
              </button>
            )}
          </div>
        ) : undefined
      }
      footer={selectedProjectId !== null ? packBar : undefined}
      bodyClassName={
        selectedProjectId !== null
          ? "aiw-floating-panel__body--split"
          : undefined
      }
      onClick={handlePanelClick}
    >
      {body}
    </FloatingPanelShell>
  );
}

// ------------------------------------------------------------
// ITEM ROW
// ------------------------------------------------------------

function ItemRow({
  item,
  selected,
  checkboxChecked,
  menuPage,
  moveTargets,
  itemsController,
  resolveProjectName,
  hasActiveInlineEdit,
  requestRender,
}: ItemRowProps) {
  // Whitespace-only titles are untitled (vanilla createItemRow
  // trimmed; a truthiness check would let "   " pass as a title).
  const hasTitle = item.title.trim().length > 0;

  function handleMenuTriggerClick(event: MouseEvent): void {
    event.stopPropagation();
    // Same guard the vanilla delegation table had: no menus while
    // an inline edit is open elsewhere.
    if (hasActiveInlineEdit()) return;

    // Same trigger toggles closed; another row's trigger replaces
    // (last write wins, and openItemMenu always lands on root).
    if (getOpenItemMenu()?.itemId === item.id) {
      closeItemMenu();
    } else {
      openItemMenu(item.id);
    }
    requestRender();
  }

  function handleShowMovePicker(): void {
    // In-place morph: same menu surface, picker page.
    showItemMenuMovePicker();
    requestRender();
  }

  async function handleMoveTarget(target: Project): Promise<void> {
    // Close-then-dispatch: the menu leaves the DOM NOW. The
    // controller's own re-render arrives whenever the async move
    // lands, and must not be the thing that closes the menu.
    closeItemMenu();
    requestRender();
    await itemsController.moveItem(
      item.id,
      target.id,
      resolveProjectName(target.id),
    );
  }

  async function handleTogglePin(): Promise<void> {
    closeItemMenu();
    requestRender();
    await itemsController.setPinned(item.id, item.pinned !== true);
  }

  async function handleDelete(): Promise<void> {
    const selectedProjectId = getSelectedProjectId();
    if (selectedProjectId === null) return;

    // Close and repaint BEFORE asking, so the menu isn't left open
    // behind the dialog.
    closeItemMenu();
    requestRender();

    const ok = await confirmDialog({
      title: "Delete this item?",
      message: hasTitle ? `“${item.title}” will be deleted.` : "This item will be deleted.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    await itemsController.deleteItem(item.id, selectedProjectId);
  }

  return (
    <div
      className={`aiw-item-row${selected ? " aiw-item-row--selected" : ""}${
        menuPage !== null ? " aiw-item-row--menu-open" : ""
      }`}
      onClick={() => itemsController.selectItem(item.id)}
    >
      {/* v0.13: the box is SELECTION (what the selection bar acts
          on), for pinned items too. stopPropagation: selecting must
          not also open the row. Shift-click selects a range. */}
      <input
        type="checkbox"
        className="aiw-item-select"
        aria-label={`Select ${hasTitle ? item.title : "Untitled"}`}
        checked={checkboxChecked}
        onChange={(event) =>
          itemsController.toggleSelection(
            item.id,
            (event.nativeEvent as globalThis.MouseEvent).shiftKey === true,
          )
        }
        onClick={(event) => {
          event.stopPropagation();
          // A tick still dismisses an open row menu.
          if (menuPage !== null) {
            closeItemMenu();
            requestRender();
          }
        }}
      />

      {/* Type indicator: projected from item.type alone; the
          title attribute doubles as a zero-listener tooltip. */}
      <span
        className={`aiw-item-type aiw-item-type--${item.type}`}
        title={item.type}
      >
        <Icon name={ITEM_TYPE_ICONS[item.type]} size={15} />
      </span>

      <span
        className={
          hasTitle ? "aiw-item-text" : "aiw-item-text aiw-item-text--untitled"
        }
      >
        {hasTitle ? item.title : "Untitled"}
      </span>

      {item.pinned === true && (
        <span className="aiw-item-pin" title="Pinned: always in the pack">
          <Icon name="pin" size={14} />
        </span>
      )}

      <button
        type="button"
        className="aiw-row-menu-trigger"
        aria-label="More actions"
        onClick={handleMenuTriggerClick}
      >
        <Icon name="more" />
      </button>

      {/* Row menu: PROJECTED from itemsMenuState, never toggled in
          the DOM. Menu items carry the shared aiw-row-menu-item
          class (styling) PLUS their behavior-hook class. */}
      {menuPage === "root" && (
        <div
          className="aiw-row-menu"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="aiw-row-menu-item aiw-item-menu-pin"
            onClick={handleTogglePin}
          >
            {item.pinned === true ? "Unpin" : "Pin to context pack"}
          </button>
          <button
            type="button"
            className="aiw-row-menu-item aiw-item-menu-move"
            onClick={handleShowMovePicker}
          >
            Move to…
          </button>
          <button
            type="button"
            className="aiw-row-menu-item aiw-row-menu-item--danger aiw-item-menu-delete"
            onClick={handleDelete}
          >
            Delete
          </button>
        </div>
      )}

      {menuPage === "movePicker" && (
        <div
          className="aiw-row-menu aiw-row-menu--picker"
          onClick={(event) => event.stopPropagation()}
        >
          {moveTargets.length === 0 && (
            <div className="aiw-row-menu-empty">No other projects</div>
          )}
          {moveTargets.map((target) => (
            <button
              type="button"
              key={target.id}
              className="aiw-row-menu-item aiw-item-menu-move-target"
              onClick={() => handleMoveTarget(target)}
            >
              {target.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// SELECTION BAR (v0.13)
// ------------------------------------------------------------
// Top of the list: select all / none, and with a selection, what can
// be done to it: Move, Pin or Unpin, Delete. Ticked items are also in
// the context pack (the pack bar at the bottom shows it live). The Move picker is local UI state: it closes on a
// pick or on its own button.

type SelectionBarProps = {
  items: Item[];
  selectedIds: string[];
  moveTargets: Project[];
  itemsController: ItemsController;
};

function SelectionBar({
  items,
  selectedIds,
  moveTargets,
  itemsController,
}: SelectionBarProps) {
  const [moveOpen, setMoveOpen] = useState(false);
  const moveRef = useRef<HTMLDivElement>(null);
  useDismiss(moveRef, moveOpen, () => setMoveOpen(false));
  const count = selectedIds.length;
  // Owner's report: with the selection emptied the menu vanished with
  // the actions, then came back on the next tick. It closes instead.
  useEffect(() => {
    if (count === 0) setMoveOpen(false);
  }, [count]);
  const all = count > 0 && count === items.length;
  const allRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = count > 0 && !all;
  }, [count, all]);

  const selected = items.filter((item) => selectedIds.includes(item.id));
  const allPinned = selected.length > 0 && selected.every((item) => item.pinned === true);

  async function handleDelete(): Promise<void> {
    const ok = await confirmDialog({
      title: count === 1 ? "Delete this item?" : `Delete ${count} items?`,
      message:
        count === 1
          ? "The selected item will be deleted."
          : "A safety copy is kept in Backup and restore.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) await itemsController.deleteSelected();
  }

  return (
    <div
      className={
        count > 0 ? "aiw-selection-bar aiw-selection-bar--active" : "aiw-selection-bar"
      }
    >
      <input
        ref={allRef}
        type="checkbox"
        className="aiw-item-select aiw-selection-all"
        aria-label={all ? "Select none" : "Select all"}
        checked={all}
        onChange={() =>
          itemsController.setSelection(all ? [] : items.map((item) => item.id))
        }
      />
      <span className="aiw-selection-count">
        {count === 0
          ? `${items.length} ${items.length === 1 ? "item" : "items"}`
          : `${count} selected`}
      </span>
      {count > 0 && (
        <div className="aiw-selection-actions">
          <div className="aiw-selection-move" ref={moveRef}>
            <button
              type="button"
              className="aiw-icon-button"
              aria-label="Move to…"
              title="Move to…"
              aria-expanded={moveOpen}
              onClick={() => setMoveOpen((open) => !open)}
            >
              <Icon name="move" />
            </button>
            {moveOpen && (
              <div
                className="aiw-row-menu aiw-row-menu--picker aiw-selection-move-menu"
                onKeyDown={(event) => moveMenuFocus(event, event.currentTarget)}
              >
                {moveTargets.length === 0 && (
                  <div className="aiw-row-menu-empty">No other projects</div>
                )}
                {moveTargets.map((target) => (
                  <button
                    type="button"
                    key={target.id}
                    className="aiw-row-menu-item"
                    onClick={() => {
                      setMoveOpen(false);
                      void itemsController.moveSelected(target.id, target.name);
                    }}
                  >
                    {target.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            className={allPinned ? "aiw-icon-button aiw-icon-button--on" : "aiw-icon-button"}
            aria-label={allPinned ? "Unpin" : "Pin to context pack"}
            title={allPinned ? "Unpin" : "Pin to context pack"}
            onClick={() => void itemsController.pinSelected(!allPinned)}
          >
            <Icon name={allPinned ? "pinOff" : "pin"} />
          </button>
          <button
            type="button"
            className="aiw-icon-button aiw-icon-button--danger"
            aria-label="Delete"
            title="Delete"
            onClick={() => void handleDelete()}
          >
            <Icon name="trash" />
          </button>
          <button
            type="button"
            className="aiw-icon-button"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={() => itemsController.setSelection([])}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// ITEM DETAIL REGION
// ------------------------------------------------------------

function ItemDetailRegion({
  item,
  itemsController,
  notify,
  chat,
  requestRender,
}: ItemDetailRegionProps) {
  // Keyed-remount contract: the parent renders this component
  // with key={item.id}, so these initializers re-run per item.
  // Draft wins over the stored value; ?? keeps a deliberately
  // cleared ("") draft from resurrecting the old text.
  const [detailTitle, setDetailTitle] = useState(
    () => getItemDetailTitleDraft(item.id) ?? item.title,
  );
  const [detailContent, setDetailContent] = useState(
    () => getItemDetailContentDraft(item.id) ?? item.content,
  );

  function handleTitleChange(value: string): void {
    setDetailTitle(value);
    setItemDetailTitleDraft(item.id, value);
  }

  function handleContentChange(value: string): void {
    setDetailContent(value);
    setItemDetailContentDraft(item.id, value);
  }

  async function handleSave(): Promise<void> {
    const trimmedTitle = detailTitle.trim();
    if (trimmedTitle.length === 0 && detailContent.trim().length === 0) {
      notify("Add a title or some content");
      return;
    }

    await itemsController.updateItem(item.id, trimmedTitle, detailContent);

    // The item PROP is stale here: the controller reloaded items
    // before resolving, but this component re-renders on the NEXT
    // pass. Read the fresh stored values from the module directly.
    const fresh = getItems().find((candidate) => candidate.id === item.id);
    setDetailTitle(getItemDetailTitleDraft(item.id) ?? fresh?.title ?? "");
    setDetailContent(
      getItemDetailContentDraft(item.id) ?? fresh?.content ?? "",
    );
  }

  // ----------------------------------------------------------
  // CONVERSATION SPLIT / TRIM (v0.12)
  // ----------------------------------------------------------
  const transcript = item.type === "conversation" ? parseTranscript(detailContent) : null;
  const trimming = transcript !== null && getTrimmingItemId() === item.id;

  async function handleSaveTrimmed(current: Transcript): Promise<void> {
    const kept = current.messages.filter((_, index) => !isTrimRemoved(index));
    const text = formatTranscript({ header: current.header, messages: kept });
    endTrim();
    setDetailContent(text);
    setItemDetailContentDraft(item.id, text);
    await itemsController.updateItem(item.id, detailTitle.trim(), text);
    notify(`Trimmed to ${kept.length} messages`);
  }

  // ----------------------------------------------------------
  // PROVENANCE
  //
  // Built only from STORED facts, never drafts: an unsaved edit
  // must not change where these anchors go. Truthiness guards
  // (not undefined-checks) because legacy captures hold "" in
  // sourceUrl. The strip renders only when non-empty so plain
  // notes never show an empty padded block — and the FORM is its
  // SIBLING in the detail column, never its child, or the strip's
  // flex-shrink: 0 box strangles the elastic textarea.
  // ----------------------------------------------------------

  const sourceUrl = item.meta.sourceUrl;
  const linkTarget = item.type === "link" ? item.content.trim() : "";
  const hasProvenance = Boolean(sourceUrl) || linkTarget !== "";

  return (
    <>
      {hasProvenance && (
        <div className="aiw-item-detail-source">
          {sourceUrl && (
            <div className="aiw-item-detail-source-line">
              From{" "}
              <a
                className="aiw-item-detail-source-link"
                href={sourceUrl}
                target="_blank"
                // noopener: sever window.opener so the opened page
                // can never navigate this tab (reverse tabnabbing).
                rel="noopener noreferrer"
              >
                {/* || not ??: an empty-string title must fall back
                    to the URL. */}
                {item.meta.sourceTitle || sourceUrl}
              </a>
            </div>
          )}
          {linkTarget !== "" && (
            <div className="aiw-item-detail-source-line">
              <a
                className="aiw-item-detail-source-link"
                href={linkTarget}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open link
              </a>
            </div>
          )}
        </div>
      )}

      {/* Fills the column: the title keeps its content height, the
          content textarea absorbs the free space, and the save
          button pins to the bottom (panels/items.css). */}
      <div className="aiw-item-detail-form">
        <input
          type="text"
          className="aiw-item-detail-title"
          value={detailTitle}
          onChange={(event) => handleTitleChange(event.target.value)}
        />
        {/* v0.12: a saved conversation can be split or trimmed. Both
            act on what the field shows now (unsaved edits included),
            and only for transcripts the extension wrote. */}
        {transcript && !trimming && (
          <div className="aiw-conversation-actions">
            <button
              type="button"
              className="aiw-conversation-split"
              title="One snippet per message, in this project. This conversation is kept."
              onClick={async () => {
                // v0.12.1: Split adds several items at once; say exactly
                // what will happen before doing it (owner's report).
                const count = transcript.messages.filter((m) => m.body.trim()).length;
                const confirmed = await confirmDialog({
                  title: `Split into ${count} items?`,
                  message:
                    "Each message becomes its own snippet in this project. " +
                    "The conversation itself stays as it is.",
                  confirmLabel: "Split",
                });
                if (confirmed) void itemsController.splitConversation(item, detailContent);
              }}
            >
              Split into items
            </button>
            <button
              type="button"
              className="aiw-conversation-trim"
              title="Remove messages you don't need"
              onClick={() => {
                startTrim(item.id);
                requestRender();
              }}
            >
              Trim…
            </button>
          </div>
        )}
        {trimming && transcript ? (
          <ol className="aiw-trim-list">
            {transcript.messages.map((message, index) => {
              const removed = isTrimRemoved(index);
              return (
                <li
                  key={index}
                  className={`aiw-trim-row${removed ? " aiw-trim-row--removed" : ""}`}
                >
                  <span className="aiw-trim-speaker">{message.speaker}</span>
                  <span className="aiw-trim-preview">{message.body.slice(0, 160)}</span>
                  <button
                    type="button"
                    className="aiw-trim-toggle"
                    aria-label={removed ? "Keep this message" : "Remove this message"}
                    title={removed ? "Keep" : "Remove"}
                    onClick={() => {
                      toggleTrimRemoved(index);
                      requestRender();
                    }}
                  >
                    <Icon name={removed ? "undo" : "close"} size={14} />
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <textarea
            className="aiw-item-detail-content"
            value={detailContent}
            onChange={(event) => handleContentChange(event.target.value)}
          />
        )}
        {trimming && transcript ? (
          <div className="aiw-conversation-actions">
            <button
              type="button"
              className="aiw-item-detail-save aiw-trim-save"
              disabled={getTrimRemovedCount() === 0}
              onClick={() => void handleSaveTrimmed(transcript)}
            >
              Save trimmed ({transcript.messages.length - getTrimRemovedCount()} of{" "}
              {transcript.messages.length} messages)
            </button>
            <button
              type="button"
              className="aiw-trim-cancel"
              onClick={() => {
                endTrim();
                requestRender();
              }}
            >
              Cancel
            </button>
          </div>
        ) : null}
        {/* Inserts what the form shows now, unsaved edits included:
            you see it, you get it. */}
        {!trimming && chat && (
          <button
            type="button"
            className="aiw-item-detail-insert"
            title={`Put this text into the ${chat.siteLabel} prompt box (it is not sent)`}
            onClick={() => void chat.insert(detailContent)}
          >
            Insert into chat
          </button>
        )}
        {!trimming && (
          <button
            type="button"
            className="aiw-item-detail-save"
            onClick={handleSave}
          >
            Save
          </button>
        )}
      </div>
    </>
  );
}
