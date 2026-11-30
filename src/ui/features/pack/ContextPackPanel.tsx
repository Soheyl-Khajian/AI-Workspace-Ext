// src/ui/features/pack/ContextPackPanel.tsx
// ------------------------------------------------------------
// CONTEXT PACK PANEL (v0.11)
// ------------------------------------------------------------
//
// Responsibility:
// - show the project's pack: instructions (editable, saved on blur),
//   what's in it in order (pinned, then ticked; ↑ ↓ for this session;
//   ✕ to untick), the token estimate with warnings, a preview
// - hand the pack text to the controller: insert into this chat,
//   copy, or open a new chat on a chosen site
//
// IMPORTANT:
// - the items, ticks and project arrive as PROPS from the
//   composition root: this feature imports no sibling feature's state
// - half-typed instructions live in packState (draft), so a
//   re-render never loses them; the pack text uses what you see
// ------------------------------------------------------------

import { Icon } from "../../shared/icons";
import { useEffect, useState } from "react";
import type { Item } from "../../../models/item";
import type { Project } from "../../../models/project";
import { SITE_IDS, SITE_LABELS } from "../../../models/site";
import { FloatingPanelShell } from "../../shared/FloatingPanelShell";
import { PanelState } from "../../shared/PanelState";
import { openPanel } from "../../core/floatingUiState";
import type { PackController } from "./packController";
import {
  buildPack,
  estimateTokens,
  LARGE_PACK_TOKENS,
  moveInOrder,
  packOrder,
  packSizeLevel,
  VERY_LARGE_PACK_TOKENS,
} from "./buildPack";
import {
  getInstructionsDraft,
  getSessionOrder,
  isPreviewOpen,
  setInstructionsDraft,
  setPreviewOpen,
  setSessionOrder,
} from "./packState";

type Props = {
  project: Project | null;
  /** The selected project's loaded items. */
  items: Item[];
  /** Ticked item ids, in tick order. */
  tickedIds: string[];
  onUntick: (itemId: string) => void;
  packController: PackController;
  /** Can the pack be inserted into a prompt box on this page? */
  canInsertHere: boolean;
  requestRender: () => void;
};

const formatTokens = (n: number) => `≈ ${n.toLocaleString("en-US")}`;

export function ContextPackPanel(props: Props) {
  if (props.project === null) {
    return (
      <FloatingPanelShell
        title="Context pack"
        onBackClick={() => {
          openPanel("projects");
          props.requestRender();
        }}
      >
        <PanelState variant="placeholder" message="Select a project first" />
      </FloatingPanelShell>
    );
  }
  // key: switching projects rebuilds the view, so the instructions
  // field re-hydrates for the new project.
  return <PackView key={props.project.id} {...props} project={props.project} />;
}

function PackView({
  project,
  items,
  tickedIds,
  onUntick,
  packController,
  canInsertHere,
  requestRender,
}: Props & { project: Project }) {
  const [instructions, setInstructions] = useState(
    () => getInstructionsDraft(project.id) ?? project.instructions ?? "",
  );

  // v0.12: this is now "the project whose pack you last built", the
  // one Alt+Shift+L inserts.
  useEffect(() => {
    packController.remember(project.id);
  }, [packController, project.id]);

  const ordered = packOrder(items, tickedIds, getSessionOrder(project.id));
  const text = buildPack({ projectName: project.name, instructions, items: ordered });
  const tokens = estimateTokens(text);
  const level = packSizeLevel(tokens);
  const previewOpen = isPreviewOpen();

  function back(): void {
    openPanel("items");
    requestRender();
  }

  function move(itemId: string, step: -1 | 1): void {
    setSessionOrder(
      project.id,
      moveInOrder(
        ordered.map((item) => item.id),
        itemId,
        step,
      ),
    );
    requestRender();
  }

  return (
    <FloatingPanelShell
      title="Context pack"
      context={{ label: project.name, muted: false }}
      onBackClick={back}
      onContextClick={back}
      headerActions={
        <span
          className={`aiw-pack-tokens aiw-pack-tokens--${level}`}
          title="A rough estimate (about 4 characters per token)"
        >
          {formatTokens(tokens)} tokens
        </span>
      }
      bodyClassName="aiw-pack-body"
      footer={
        <div className="aiw-pack-actions">
          <div className="aiw-pack-actions-row">
            {canInsertHere && (
              <button
                type="button"
                className="aiw-pack-insert"
                onClick={() => void packController.insertHere(text)}
              >
                Insert into this chat
              </button>
            )}
            <button
              type="button"
              className="aiw-pack-copy"
              onClick={() => void packController.copy(text)}
            >
              Copy
            </button>
          </div>
          <div className="aiw-pack-actions-row aiw-pack-newchat">
            <span className="aiw-pack-newchat-label">New chat in</span>
            {SITE_IDS.map((site) => (
              <button
                type="button"
                key={site}
                className="aiw-pack-newchat-site"
                title={`Open a new ${SITE_LABELS[site]} chat with this pack in its prompt box (not sent)`}
                onClick={() => void packController.newChat(site, text)}
              >
                {SITE_LABELS[site]}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <label className="aiw-pack-section-label" htmlFor="aiw-pack-instructions">
        Instructions
      </label>
      <textarea
        id="aiw-pack-instructions"
        className="aiw-pack-instructions"
        placeholder="A standing prompt for this project, at the top of every pack. E.g. who you are, the goal, constraints, tone."
        value={instructions}
        onChange={(event) => {
          setInstructions(event.target.value);
          setInstructionsDraft(project.id, event.target.value);
        }}
        onBlur={() => void packController.saveInstructions(project.id, instructions)}
      />

      <div className="aiw-pack-section-label">In this pack</div>
      {ordered.length === 0 ? (
        <PanelState
          variant="empty"
          message="Nothing here yet. Pin items (row menu) or tick them in the Items list."
        />
      ) : (
        <ol className="aiw-pack-list">
          {ordered.map((item, index) => (
            <li key={item.id} className="aiw-pack-row">
              <span
                className="aiw-pack-row-mark"
                title={item.pinned ? "Pinned: always in the pack" : "Ticked for this pack"}
              >
                <Icon name={item.pinned ? "pin" : "check"} size={14} />
              </span>
              <span className="aiw-pack-row-title">
                {item.title.trim() || "Untitled"}
                <span className="aiw-pack-row-type"> · {item.type}</span>
              </span>
              <span className="aiw-pack-row-tokens">
                {formatTokens(estimateTokens(`### ${item.title}\n\n${item.content}`))}
              </span>
              <button
                type="button"
                className="aiw-pack-row-move"
                aria-label="Move up"
                disabled={index === 0}
                onClick={() => move(item.id, -1)}
              >
                <Icon name="chevronDown" size={14} className="aiw-icon--flip" />
              </button>
              <button
                type="button"
                className="aiw-pack-row-move"
                aria-label="Move down"
                disabled={index === ordered.length - 1}
                onClick={() => move(item.id, 1)}
              >
                <Icon name="chevronDown" size={14} />
              </button>
              {item.pinned ? (
                <span className="aiw-pack-row-remove-spacer" />
              ) : (
                <button
                  type="button"
                  className="aiw-pack-row-remove"
                  aria-label="Remove from this pack"
                  title="Remove from this pack (untick)"
                  onClick={() => {
                    onUntick(item.id);
                    requestRender();
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </li>
          ))}
        </ol>
      )}

      {level !== "ok" && (
        <div className={`aiw-pack-warning aiw-pack-warning--${level}`}>
          {level === "very-large"
            ? `Very large (over ${VERY_LARGE_PACK_TOKENS.toLocaleString("en-US")} tokens): may not fit some models, and uses up usage limits fast.`
            : `Large (over ${LARGE_PACK_TOKENS.toLocaleString("en-US")} tokens): consider leaving some items out.`}
        </div>
      )}

      <button
        type="button"
        className="aiw-pack-preview-toggle"
        aria-expanded={previewOpen}
        onClick={() => {
          setPreviewOpen(!previewOpen);
          requestRender();
        }}
      >
        {previewOpen ? "Hide preview" : "Preview"}
      </button>
      {previewOpen && <pre className="aiw-pack-preview">{text || "(empty)"}</pre>}
    </FloatingPanelShell>
  );
}
