// src/ui/core/orbMenu.ts
// ------------------------------------------------------------
// ORB MENU (v0.13)
// ------------------------------------------------------------
//
// Responsibility:
// - the vertical menu above the orb (replaces v0.4's radial fan,
//   which couldn't grow past three entries): the current project
//   first, then the actions, each with an icon and its shortcut
// - plain DOM, rendered into #aiw-orb-actions; clicks go to one
//   injected onAction(id), so this module knows no features
//
// IMPORTANT:
// - rebuilt only when what it shows changes (the composition root
//   calls render on every UI render)
// - pointerdown is prevented on the menu so a click on it doesn't
//   clear the page's text selection
// ------------------------------------------------------------

import { moveMenuFocus } from "../shared/menuKeys";
import { createIconElement, type IconName } from "../shared/icons";

export type OrbMenuActionId =
  | "project"
  | "workspace"
  | "compare"
  | "search"
  | "pack"
  | "backup"
  | "settings";

type OrbMenuEntry = {
  id: Exclude<OrbMenuActionId, "project">;
  label: string;
  icon: IconName;
  shortcut?: string;
};

export const ORB_MENU_ENTRIES: readonly OrbMenuEntry[] = [
  { id: "workspace", label: "Open workspace", icon: "window", shortcut: "Alt+Shift+O" },
  { id: "compare", label: "Ask all three", icon: "compare", shortcut: "Alt+Shift+C" },
  { id: "search", label: "Search", icon: "search" },
  { id: "pack", label: "Insert context pack", icon: "pack", shortcut: "Alt+Shift+L" },
  { id: "backup", label: "Backup and restore", icon: "backup" },
  { id: "settings", label: "Settings", icon: "settings" },
];

export type OrbMenuView = {
  expanded: boolean;
  /** The current project's name, or null when there is none. */
  projectName: string | null;
};

export type OrbMenu = {
  render: (view: OrbMenuView) => void;
};

export function createOrbMenu(
  containerEl: HTMLElement,
  onAction: (id: OrbMenuActionId) => void,
): OrbMenu {
  let renderedKey: string | null = null;

  function item(id: OrbMenuActionId, icon: HTMLElement | SVGElement, label: string, extra?: Node) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "aiw-orb-menu__item";
    button.dataset.actionId = id;
    button.setAttribute("role", "menuitem");
    const text = document.createElement("span");
    text.className = "aiw-orb-menu__label";
    text.textContent = label;
    button.append(icon, text);
    if (extra) button.append(extra);
    button.addEventListener("click", () => onAction(id));
    return button;
  }

  function render(view: OrbMenuView): void {
    const key = view.expanded ? `open:${view.projectName ?? ""}` : "closed";
    if (key === renderedKey) return;
    renderedKey = key;
    containerEl.textContent = "";
    if (!view.expanded) return;

    const menu = document.createElement("div");
    menu.className = "aiw-orb-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "AI Workspace");
    menu.addEventListener("pointerdown", (event) => event.preventDefault());
    menu.addEventListener("mousedown", (event) => event.preventDefault());
    menu.addEventListener("keydown", (event) => moveMenuFocus(event, menu));

    // The current project: where saves go, what the window opens on.
    const badge = document.createElement("span");
    badge.className = "aiw-orb-menu__badge";
    badge.textContent = (view.projectName ?? "?").trim().charAt(0).toUpperCase() || "?";
    const hint = document.createElement("span");
    hint.className = "aiw-orb-menu__hint";
    hint.textContent = "Current project";
    const projectRow = item(
      "project",
      badge,
      view.projectName ?? "Choose a project",
      hint,
    );
    projectRow.classList.add("aiw-orb-menu__item--project");
    if (view.projectName === null) projectRow.classList.add("aiw-orb-menu__item--muted");
    menu.append(projectRow);

    const separator = document.createElement("div");
    separator.className = "aiw-orb-menu__separator";
    menu.append(separator);

    for (const entry of ORB_MENU_ENTRIES) {
      let kbd: HTMLElement | undefined;
      if (entry.shortcut) {
        kbd = document.createElement("kbd");
        kbd.className = "aiw-orb-menu__shortcut";
        kbd.textContent = entry.shortcut;
      }
      menu.append(item(entry.id, createIconElement(entry.icon), entry.label, kbd));
    }

    containerEl.append(menu);
  }

  return { render };
}
