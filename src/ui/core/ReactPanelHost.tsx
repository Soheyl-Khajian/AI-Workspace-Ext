// src/ui/core/ReactPanelHost.tsx
// ------------------------------------------------------------
// REACT PANEL HOST
// ------------------------------------------------------------
//
// Responsibility:
//
// - the single React entry component: everything React renders
//   in the floating UI lives under this component
// - receives the active panel id from renderUi on every render
//   pass and routes it: every panel renders here; null means no
//   panel is open (sole router since v0.8 Slice 4)
// - the probe attribute proves the root survives re-renders
//
// IMPORTANT:
//
// - mounted ONCE by the composition root into #aiw-react-panels,
//   the only panel container (the vanilla #aiw-orb-panels sibling
//   was buried with its coordinator); the root survives every
//   renderUi pass — React reconciles, nothing wipes
// - projects/projectName arrive as PROPS computed by renderUi:
//   the items feature must never import projectsState (sibling
//   decoupling rule)
// ------------------------------------------------------------
import { SettingsPanel } from "../features/settings/SettingsPanel";
import type { Settings } from "../features/settings/settings";
import type { ChatBridge, OrbPanelId } from "./types";
import type { Project } from "../../models/project";
import type { BackupController } from "../features/backup/backupController";
import type { ItemsController } from "../features/items/itemsController";
import type { ProjectsController } from "../features/projects/projectsController";
import { BackupPanel } from "../features/backup/BackupPanel";
import { ItemsPanel } from "../features/items/ItemsPanel";
import { ProjectsPanel } from "../features/projects/ProjectsPanel";
import { SearchPanel } from "../features/search/SearchPanel";
import { ContextPackPanel } from "../features/pack/ContextPackPanel";
import { WelcomePanel } from "../features/welcome/WelcomePanel";
import type { WelcomeController } from "../features/welcome/welcomeController";
import type { PackController } from "../features/pack/packController";
import type { Item } from "../../models/item";
import { WindowChromeContext, type WindowChrome } from "../shared/windowChrome";
import { PackBar } from "../features/pack/PackBar";
import { openPanel } from "./floatingUiState";
import { requestCreateProjectFocus } from "../features/projects/projectsDraftState";

type Props = {
  activePanel: OrbPanelId | null;
  backupController: BackupController;
  projectsController: ProjectsController;
  itemsController: ItemsController;
  projects: Project[];
  projectName: string | null;
  openProject: (projectId: string) => void;
  notify: (message: string) => void;
  resolveProjectName: (projectId: string) => string;
  hasActiveInlineEdit: () => boolean;
  requestRender: () => void;
  chat: ChatBridge | null;
  // v0.11 pack view inputs, assembled by renderUi (the pack feature
  // imports no sibling state).
  pack: {
    project: Project | null;
    items: Item[];
    tickedIds: string[];
    onUntick: (itemId: string) => void;
    controller: PackController;
  };
  welcomeController: WelcomeController;
  /** v0.13: close / move / resize the window (inert when omitted). */
  windowChrome?: WindowChrome;
  /** v0.13: the extension's settings and how to change them. */
  settings?: { value: Settings; onChange: (patch: Partial<Settings>) => void };
};

export function ReactPanelHost({
  activePanel,
  backupController,
  projectsController,
  itemsController,
  projects,
  projectName,
  openProject,
  notify,
  resolveProjectName,
  hasActiveInlineEdit,
  requestRender,
  chat,
  pack,
  welcomeController,
  windowChrome,
  settings,
}: Props) {
  // "New project…" (switcher, Save ▾): the Projects panel with its
  // name field focused.
  function startNewProject(): void {
    requestCreateProjectFocus();
    openPanel("projects");
    requestRender();
  }

  const panels = (
    <div data-aiw-react="ready">
      {activePanel === "backup" ? (
        <BackupPanel backupController={backupController} />
      ) : null}
      {activePanel === "search" ? (
        <SearchPanel openProject={openProject} />
      ) : null}
      {activePanel === "projects" ? (
        <ProjectsPanel
          projectsController={projectsController}
          notify={notify}
          requestRender={requestRender}
        />
      ) : null}
      {activePanel === "items" ? (
        <ItemsPanel
          itemsController={itemsController}
          projects={projects}
          projectName={projectName}
          notify={notify}
          resolveProjectName={resolveProjectName}
          hasActiveInlineEdit={hasActiveInlineEdit}
          requestRender={requestRender}
          chat={chat}
          onSwitchProject={openProject}
          onNewProject={startNewProject}
          packBar={
            pack.project !== null ? (
              <PackBar
                project={pack.project}
                items={pack.items}
                tickedIds={pack.tickedIds}
                packController={pack.controller}
                canInsertHere={chat !== null}
                onUseAll={(itemIds) => itemsController.setSelection(itemIds)}
                onOpen={() => {
                  openPanel("pack");
                  requestRender();
                }}
              />
            ) : undefined
          }
        />
      ) : null}
      {activePanel === "settings" && settings ? (
        <SettingsPanel settings={settings.value} onChange={settings.onChange} />
      ) : null}
      {activePanel === "welcome" ? (
        <WelcomePanel welcomeController={welcomeController} />
      ) : null}
      {activePanel === "pack" ? (
        <ContextPackPanel
          project={pack.project}
          items={pack.items}
          tickedIds={pack.tickedIds}
          onUntick={pack.onUntick}
          packController={pack.controller}
          canInsertHere={chat !== null}
          requestRender={requestRender}
        />
      ) : null}
    </div>
  );
  return windowChrome ? (
    <WindowChromeContext.Provider value={windowChrome}>{panels}</WindowChromeContext.Provider>
  ) : (
    panels
  );
}
