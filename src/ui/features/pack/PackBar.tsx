// src/ui/features/pack/PackBar.tsx
// ------------------------------------------------------------
// PACK BAR (v0.13): the context pack, always visible and live
// ------------------------------------------------------------
//
// Responsibility:
// - the bottom of the Items window: what is in this project's pack
//   right now (pinned + ticked items, plus instructions), its size,
//   and ONE main action, Insert into chat, with Copy and "New chat
//   in …" in its menu. "Open pack" shows the full pack view
//   (instructions, order, preview).
// - never a dead end: with nothing pinned or ticked it offers to use
//   every item, so a first pack is one click away
//
// IMPORTANT:
// - composed by ReactPanelHost into ItemsPanel's footer: the items
//   feature never imports this one (sibling rule); ticks and the
//   "use all" door come in as props
// - the text is built exactly as the pack view builds it (same
//   order, same draft instructions), so both always agree
// ------------------------------------------------------------

import { moveMenuFocus } from "../../shared/menuKeys";
import { useRef, useState } from "react";
import { useDismiss } from "../../shared/useDismiss";
import type { Item } from "../../../models/item";
import type { Project } from "../../../models/project";
import { SITE_IDS, SITE_LABELS } from "../../../models/site";
import { Icon } from "../../shared/icons";
import type { PackController } from "./packController";
import { buildPack, estimateTokens, packOrder, packSizeLevel } from "./buildPack";
import { getInstructionsDraft, getSessionOrder } from "./packState";

type Props = {
  project: Project;
  items: Item[];
  tickedIds: string[];
  packController: PackController;
  /** Is there a prompt box on this page to insert into? */
  canInsertHere: boolean;
  /** Tick these items (the "use all" door). */
  onUseAll: (itemIds: string[]) => void;
  /** Show the full pack view. */
  onOpen: () => void;
};

export const formatTokenCount = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);

export function PackBar({
  project,
  items,
  tickedIds,
  packController,
  canInsertHere,
  onUseAll,
  onOpen,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const splitRef = useRef<HTMLDivElement>(null);
  useDismiss(splitRef, menuOpen, () => setMenuOpen(false));
  const instructions = getInstructionsDraft(project.id) ?? project.instructions ?? "";
  const ordered = packOrder(items, tickedIds, getSessionOrder(project.id));
  const text = buildPack({ projectName: project.name, instructions, items: ordered });
  const tokens = estimateTokens(text);
  const level = packSizeLevel(tokens);
  const empty = ordered.length === 0 && instructions.trim() === "";

  // "Use all": offered whenever no ITEM is in the pack yet, even if
  // the instructions alone already make one.
  const all = items.map((item) => item.id);
  const useAll =
    ordered.length === 0 && items.length > 0 ? (
      <button
        type="button"
        className={
          empty
            ? "aiw-button aiw-button--primary aiw-pack-bar__use-all"
            : "aiw-button aiw-pack-bar__use-all"
        }
        onClick={() => onUseAll(all)}
      >
        Use all {items.length} {items.length === 1 ? "item" : "items"}
      </button>
    ) : null;

  if (empty) {
    return (
      <div className="aiw-pack-bar aiw-pack-bar--empty">
        <div className="aiw-pack-bar__summary">
          <span className="aiw-pack-bar__title">
            <Icon name="pack" size={15} />
            Context pack
          </span>
          <span className="aiw-pack-bar__meta">
            {items.length === 0
              ? "Add items to this project to build a pack"
              : "Tick items or pin them to put them in the pack"}
          </span>
        </div>
        {useAll}
      </div>
    );
  }

  const run = (action: () => Promise<void>) => {
    setMenuOpen(false);
    packController.remember(project.id);
    void action();
  };

  return (
    <div className="aiw-pack-bar">
      <button
        type="button"
        className="aiw-pack-bar__summary aiw-pack-bar__open"
        title="Open the pack: instructions, order, preview"
        onClick={onOpen}
      >
        <span className="aiw-pack-bar__title">
          <Icon name="pack" size={15} />
          Context pack
        </span>
        <span className="aiw-pack-bar__meta">
          {ordered.length} {ordered.length === 1 ? "item" : "items"}
          {instructions.trim() ? " + instructions" : ""} ·{" "}
          <span className={`aiw-pack-bar__tokens aiw-pack-bar__tokens--${level}`}>
            ≈{formatTokenCount(tokens)} tokens
          </span>
          <span className="aiw-pack-bar__open-hint">
            Open pack <Icon name="chevronRight" size={13} />
          </span>
        </span>
      </button>
      <div className="aiw-pack-bar__actions">
        {useAll}
        <div className="aiw-split-button" ref={splitRef}>
          {canInsertHere ? (
            <button
              type="button"
              className="aiw-button aiw-button--primary aiw-split-button__main"
              onClick={() => run(() => packController.insertHere(text))}
            >
              Insert into chat
            </button>
          ) : (
            <button
              type="button"
              className="aiw-button aiw-button--primary aiw-split-button__main"
              onClick={() => run(() => packController.copy(text))}
            >
              Copy pack
            </button>
          )}
          <button
            type="button"
            className="aiw-button aiw-button--primary aiw-split-button__more"
            aria-label="More ways to use the pack"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name="chevronDown" size={14} />
          </button>
          {menuOpen && (
            <div
                className="aiw-row-menu aiw-pack-bar__menu"
                role="menu"
                onKeyDown={(event) => moveMenuFocus(event, event.currentTarget)}
              >
              {canInsertHere && (
                <button
                  type="button"
                  role="menuitem"
                  className="aiw-row-menu-item"
                  title="Leave only the pack in the prompt box (Ctrl+Z there brings your text back)"
                  onClick={() => run(() => packController.insertHere(text, "replace"))}
                >
                  Replace prompt box
                </button>
              )}
              {canInsertHere && (
                <button
                  type="button"
                  role="menuitem"
                  className="aiw-row-menu-item"
                  onClick={() => run(() => packController.copy(text))}
                >
                  Copy
                </button>
              )}
              {SITE_IDS.map((site) => (
                <button
                  type="button"
                  role="menuitem"
                  key={site}
                  className="aiw-row-menu-item"
                  onClick={() => run(() => packController.newChat(site, text))}
                >
                  New chat in {SITE_LABELS[site]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
