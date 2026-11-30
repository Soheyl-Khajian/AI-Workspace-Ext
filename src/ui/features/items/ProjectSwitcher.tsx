// src/ui/features/items/ProjectSwitcher.tsx
// ------------------------------------------------------------
// PROJECT SWITCHER (v0.13): the window header's current project
// ------------------------------------------------------------
//
// Responsibility:
// - show the current project (coloured initial + name + chevron) and,
//   on click, a dropdown: find a project, the projects (current one
//   ticked), New project…, Manage projects
// - picking a project makes it CURRENT (the composition root stores
//   it and every tab follows)
//
// IMPORTANT:
// - projects and the doors come in as props (sibling rule)
// - open/closed and the query are local UI state: nothing to keep
//   across a re-mount
// - Escape and outside clicks close the dropdown only; Escape is
//   stopped here so it doesn't also close the window
// ------------------------------------------------------------

import { moveMenuFocus } from "../../shared/menuKeys";
import { useRef, useState } from "react";
import { useDismiss } from "../../shared/useDismiss";
import type { Project } from "../../../models/project";
import { Icon } from "../../shared/icons";

type Props = {
  projects: Project[];
  currentId: string;
  currentName: string;
  onSelect: (projectId: string) => void;
  onNewProject: () => void;
  onManage: () => void;
};

export function ProjectSwitcher({
  projects,
  currentId,
  currentName,
  onSelect,
  onNewProject,
  onManage,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useDismiss(rootRef, open, () => setOpen(false));

  const needle = query.trim().toLowerCase();
  const shown = projects.filter((p) => !needle || p.name.toLowerCase().includes(needle));

  function choose(run: () => void): void {
    setOpen(false);
    setQuery("");
    run();
  }

  return (
    <div ref={rootRef} className="aiw-switcher">
      <button
        type="button"
        className="aiw-switcher__button"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Switch project"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="aiw-switcher__badge">{currentName.trim().charAt(0).toUpperCase() || "?"}</span>
        <span className="aiw-switcher__name">{currentName}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="aiw-switcher__menu" data-no-drag>
          <div className="aiw-switcher__search">
            <Icon name="search" size={14} />
            <input
              autoFocus
              type="text"
              placeholder="Find a project"
              aria-label="Find a project"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && shown.length > 0) {
                  choose(() => onSelect(shown[0].id));
                } else if (event.key === "ArrowDown" && listRef.current) {
                  moveMenuFocus(event, listRef.current);
                }
              }}
            />
          </div>
          <div
            ref={listRef}
            className="aiw-switcher__list"
            role="listbox"
            aria-label="Projects"
            onKeyDown={(event) => {
              if (listRef.current) moveMenuFocus(event, listRef.current);
            }}
          >
            {shown.length === 0 && <div className="aiw-row-menu-empty">No matching project</div>}
            {shown.map((project) => (
              <button
                type="button"
                role="option"
                aria-selected={project.id === currentId}
                key={project.id}
                className="aiw-switcher__option"
                onClick={() => choose(() => onSelect(project.id))}
              >
                <span className="aiw-switcher__option-name">{project.name}</span>
                {project.id === currentId && <Icon name="check" size={14} />}
              </button>
            ))}
          </div>
          <div className="aiw-orb-menu__separator" />
          <button type="button" className="aiw-switcher__option" onClick={() => choose(onNewProject)}>
            <Icon name="plus" size={14} />
            <span className="aiw-switcher__option-name">New project…</span>
          </button>
          <button type="button" className="aiw-switcher__option" onClick={() => choose(onManage)}>
            <Icon name="folder" size={14} />
            <span className="aiw-switcher__option-name">Manage projects</span>
          </button>
        </div>
      )}
    </div>
  );
}
