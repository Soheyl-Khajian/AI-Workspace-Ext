// src/ui/core/floatingController.ts
// ------------------------------------------------------------
// FLOATING UI COMPOSITION ROOT
// ------------------------------------------------------------
//
// Responsibility:
//
// - construct the floating UI object graph: dom refs, feature
//   controllers, and event-handler factories (dependency injection
//   happens HERE and only here)
// - own the render cycle (renderUi) and the initial load
// - bridge features that must not know about each other
//   (cross-feature glue: hasActiveInlineEdit,
//   hasOpenRowMenu / closeAllRowMenus — the row-menu coordinator,
//   resolveProjectName, openProject, reloadAfterImport)
// - own listener lifecycle: register every contributed
//   EventBinding and return a teardown that removes them
//   symmetrically
//
// IMPORTANT:
//
// - event handlers: core orb handlers contribute EventBinding[]
//   (core/orbHandlers); React-owned panels wire their own clicks
//   in their components — this file only composes the remaining
//   core bindings
// - NO DOM creation details (floatingDom)
// - NO rendering implementation (renderers)
// - NO business logic (feature controllers)
// - NO persistent storage (storage facade)
// ------------------------------------------------------------

import { requestCreateProjectFocus } from "../features/projects/projectsDraftState";
import { DEFAULT_SETTINGS, parseSettings, type Settings } from "../features/settings/settings";
import { confirmDialog } from "../shared/confirmDialog";
import type { EventBinding } from "./eventBindings";
import type { AutoBackupSnapshot } from "../../models/backup";
import type { AutoBackupSnapshotMessage } from "../../background/messages";

import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { ReactPanelHost } from "./ReactPanelHost";
import { createFloatingDom } from "./floatingDom";
import { createOrbMenu, type OrbMenuActionId } from "./orbMenu";
import { createIconElement } from "../shared/icons";
import type { AiwMessage } from "../../background/messages";

import {
  closePanel,
  collapseOrb,
  getActivePanel,
  getLastPanel,
  isOrbExpanded,
  openPanel,
} from "./floatingUiState";
import {
  getSelectedProjectId,
  setSelectedItemId,
  setSelectedProjectId,
} from "./sessionState";
import { createOrbHandlers } from "./orbHandlers";
import { asListener } from "./eventBindings";
import { WORKSPACE_CHANGED_EVENT } from "./workspaceEvents";
import { createKeyboardHandlers } from "./keyboardHandlers";
import { createWelcomeController } from "../features/welcome/welcomeController";

/** Chrome storage key: the project whose pack was last built (v0.12). */
const LAST_PACK_PROJECT_KEY = "aiw_last_pack_project";
/** Chrome storage key: the first-run welcome has been shown (v0.12). */
const WELCOME_SHOWN_KEY = "aiw_welcome_shown";
/** Chrome storage key: the extension's settings (v0.13). */
const SETTINGS_KEY = "aiw_settings";
/** Chrome storage key: the CURRENT project, shared by every tab (v0.13). */
const CURRENT_PROJECT_KEY = "aiw_current_project";
/** Chrome storage key: the window's geometry, per site (v0.13). */
const WINDOW_GEOMETRY_KEY = "aiw_window_geometry";
/** The orb's tooltip names its shortcut (v0.12). */
export const ORB_TITLE = "AI Workspace (Alt+Shift+O)";

import { createProjectsController } from "../features/projects/projectsController";
import { getProjects } from "../features/projects/projectsState";
import { getItems } from "../features/items/itemsState";
import { getSelectedItemIds } from "../features/items/itemSelectionState";
import { createPackController } from "../features/pack/packController";
import { resetPackState } from "../features/pack/packState";
import { endTrim } from "../features/items/itemsTrimState";
import { resetProjectsDraftState } from "../features/projects/projectsDraftState";
import {
  getEditingProjectId,
  resetProjectsRenameState,
} from "../features/projects/projectsRenameState";
import {
  closeProjectMenu,
  getOpenProjectMenuId,
  resetProjectsMenuState,
} from "../features/projects/projectsMenuState";

import { createItemsController } from "../features/items/itemsController";
import { resetItemsDraftState } from "../features/items/itemsDraftState";
import {
  closeItemMenu,
  getOpenItemMenu,
  resetItemsMenuState,
} from "../features/items/itemsMenuState";

import { createBackupController } from "../features/backup/backupController";
import { AUTO_BACKUP_STORAGE_KEY } from "../../background/autoBackupWriter";
import {
  AUTO_BACKUP_DEBOUNCE_MS,
  AUTO_BACKUP_MAX_MUTATIONS,
  createAutoBackupController,
} from "../features/backup/autoBackupController";

import { resetSearchDraftState } from "../features/search/searchDraftState";

import { showToast } from "../shared/showToast";

import type { ChatBridge } from "./types";
import { adapterForPage } from "../../sites/registry";
import { SITE_LABELS } from "../../models/site";
import { createSaveOverlay } from "../features/chat/saveOverlay";
import { startHealthMonitor } from "../features/chat/adapterHealth";
import { createDevAdapterCheck } from "../features/chat/devAdapterCheck";
import {
  insertIntoChat,
  openNewChatWithPack,
  saveCodeBlock,
  saveConversation,
  saveMessage,
} from "../features/chat/chatActions";

import {
  getGeometry,
  isGeometry,
  resetGeometry,
  setGeometry,
  type Geometry,
} from "./windowGeometry";
import type { WindowChrome } from "../shared/windowChrome";

export function initFloatingController(rootEl: HTMLElement): () => void {
  // ----------------------------------------------------------
  // CONSTRUCTION (dom → controllers → handler factories)
  //
  // The only place dependencies are wired together. Function
  // declarations below (renderUi, glue) are hoisted, so passing
  // them here is safe.
  // ----------------------------------------------------------
  const dom = createFloatingDom(rootEl);
  const root = createRoot(dom.reactPanelsEl);

  const itemsController = createItemsController({
    onStateChange: renderUi,
    notify: showToast,
    // Called later, at delete time: autoBackupController exists by then.
    beforeBulkDelete: () => autoBackupController.beforeBulkDelete(),
  });

  const projectsController = createProjectsController({
    onStateChange: renderUi,
    notify: showToast,
    itemsController,
  });

  // Auto-backup wiring. Created BEFORE backupController, which
  // receives its beforeImport door as a dependency. The sendSnapshot
  // arrow is the feature's ENTIRE chrome-facing surface; the
  // controller itself never touches chrome.* APIs.
  const autoBackupController = createAutoBackupController({
    config: {
      debounceMs: AUTO_BACKUP_DEBOUNCE_MS,
      maxMutations: AUTO_BACKUP_MAX_MUTATIONS,
    },
    sendSnapshot: (reason, backup) => {
      const message: AutoBackupSnapshotMessage = {
        type: "AUTO_BACKUP_SNAPSHOT",
        reason,
        backup,
      };
      return chrome.runtime.sendMessage(message);
    },
  });
  autoBackupController.start();

  const backupController = createBackupController({
    notify: showToast,
    beforeImport: autoBackupController.beforeImport,
    onImported: reloadAfterImport,

    // The ring's read door, mirroring sendSnapshot on the write
    // side: this arrow is the restore feature's entire chrome-facing
    // surface. Reads need no queue -- only read-modify-writes do,
    // and those all live in the background writer.
    readAutoBackups: async () => {
      const result = await chrome.storage.local.get(AUTO_BACKUP_STORAGE_KEY);
      return (
        (result[AUTO_BACKUP_STORAGE_KEY] as AutoBackupSnapshot[] | undefined) ??
        []
      );
    },
    confirmDestructive: (message) =>
      confirmDialog({ title: "Replace your workspace?", message, confirmLabel: "Replace", danger: true }),
  });

  // Chat-site wiring (v0.10). The adapter is the page's only door
  // into the chat; null on a site without one, in which case the
  // hover save button and the panels' chat actions simply don't
  // exist. Everything chat-related is built from it HERE, so no
  // panel imports the chat feature.
  const adapter = adapterForPage();
  const saveOverlay = adapter
    ? createSaveOverlay({
        rootEl: dom.rootEl,
        adapter,
        onSaveMessage: (message) => saveMessage(adapter, message),
        onSaveCode: (message, block) => saveCodeBlock(adapter, message, block),
        // Where a save goes: the current project, else the Inbox.
        targetName: () => {
          const id = getSelectedProjectId();
          return id !== null ? resolveProjectName(id) : "Inbox";
        },
        // ▾: save into another project, which becomes current.
        targets: () =>
          getProjects().map((project) => ({
            id: project.id,
            name: project.name,
            current: project.id === getSelectedProjectId(),
          })),
        onNewProject: () => {
          requestCreateProjectFocus();
          openPanel("projects");
          renderUi();
        },
        onChooseTarget: (projectId) => {
          if (projectId !== getSelectedProjectId()) projectsController.restoreProject(projectId);
          renderUi();
        },
      })
    : null;
  const stopHealthMonitor = adapter
    ? startHealthMonitor({
        adapter,
        rootEl: dom.rootEl,
        orbButtonEl: dom.orbButtonEl,
        defaultTitle: ORB_TITLE,
      })
    : null;
  // Development builds only: release builds define __AIW_DEV__ as
  // false and esbuild drops this branch (and the module) entirely.
  const devAdapterCheck =
    __AIW_DEV__ && adapter ? createDevAdapterCheck({ adapter, rootEl: dom.rootEl }) : null;
  const chat: ChatBridge | null = adapter
    ? {
        siteLabel: SITE_LABELS[adapter.site],
        canSaveConversation: () => {
          try {
            return adapter.isConversationPage() && adapter.listMessages().length > 0;
          } catch {
            return false;
          }
        },
        saveConversation: () => saveConversation(adapter),
        insert: (text, mode) => insertIntoChat(adapter, text, mode),
      }
    : null;

  // v0.11 context pack: everything outside the pack feature is
  // injected here, so the feature imports no sibling.
  const packController = createPackController({
    notify: showToast,
    onStateChange: renderUi,
    reloadProjects: () => projectsController.load(),
    chat,
    openNewChat: openNewChatWithPack,
    setLastProjectId: (projectId) =>
      chrome.storage.local.set({ [LAST_PACK_PROJECT_KEY]: projectId }),
    // v0.13: Alt+Shift+L inserts the CURRENT project's pack; the last
    // pack's project is only the fallback when none is current.
    getLastProjectId: async () =>
      getSelectedProjectId() ??
      ((await chrome.storage.local.get(LAST_PACK_PROJECT_KEY))[LAST_PACK_PROJECT_KEY] as
        | string
        | undefined) ??
      null,
    openProjects: () => {
      openPanel("projects");
      renderUi();
    },
  });

  // First-run welcome (v0.12): only with an empty workspace, once.
  const welcomeController = createWelcomeController({
    hasBeenShown: async () =>
      (await chrome.storage.local.get(WELCOME_SHOWN_KEY))[WELCOME_SHOWN_KEY] === true,
    markShown: () => chrome.storage.local.set({ [WELCOME_SHOWN_KEY]: true }),
    showWelcome: () => {
      openPanel("welcome");
      renderUi();
    },
    close: () => {
      closePanel();
      renderUi();
    },
    reloadProjects: () => projectsController.load(),
    openProject,
    notify: showToast,
  });

  // Keyboard (v0.12): shortcuts and Escape; see keyboardHandlers.ts.
  const keyboardBindings = createKeyboardHandlers({
    rootEl: dom.rootEl,
    requestRender: renderUi,
    hasActiveInlineEdit,
    hasOpenRowMenu,
    closeAllRowMenus,
    insertLastPack: () => void packController.insertLastPack(),
    openCompare: () => openCompare(),
    defaultPanel: () => homePanel(),
  });

  dom.orbButtonEl.title = ORB_TITLE;
  dom.orbButtonEl.setAttribute("aria-label", "AI Workspace");
  dom.orbButtonEl.replaceChildren(createIconElement("orb", 22));

  const orbBindings = createOrbHandlers({
    rootEl: dom.rootEl,
    orbButtonEl: dom.orbButtonEl,
    requestRender: renderUi,
    hasActiveInlineEdit,
    hasOpenRowMenu,
    closeAllRowMenus,
  });

  // ----------------------------------------------------------
  // THE WINDOW (v0.13): close, move, resize; geometry per site
  // ----------------------------------------------------------
  // One storage key holds { [hostname]: Geometry }, so each site
  // remembers its own placement (the chat column differs per site).
  const siteKey = location.hostname;

  async function readGeometries(): Promise<Record<string, unknown>> {
    const stored = (await chrome.storage.local.get(WINDOW_GEOMETRY_KEY))[WINDOW_GEOMETRY_KEY];
    return typeof stored === "object" && stored !== null ? (stored as Record<string, unknown>) : {};
  }

  async function writeGeometry(geometry: Geometry | null): Promise<void> {
    const all = await readGeometries();
    if (geometry) all[siteKey] = geometry;
    else delete all[siteKey];
    await chrome.storage.local.set({ [WINDOW_GEOMETRY_KEY]: all });
  }

  const windowChrome: WindowChrome = {
    close: () => {
      closeAllRowMenus();
      closePanel();
      renderUi();
    },
    commitGeometry: (geometry) => {
      setGeometry(geometry);
      renderUi();
      void writeGeometry(getGeometry()).catch(() => {});
    },
    resetGeometry: () => {
      resetGeometry();
      renderUi();
      void writeGeometry(null).catch(() => {});
    },
  };

  void readGeometries()
    .then((all) => {
      const saved = all[siteKey];
      if (isGeometry(saved)) {
        setGeometry(saved);
        renderUi();
      }
    })
    .catch(() => {});

  // The window re-fits when the browser window shrinks.
  let resizeFrame = 0;
  function handleViewportResize(): void {
    if (resizeFrame !== 0 || getActivePanel() === null) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      renderUi();
    });
  }

  const orbMenu = createOrbMenu(dom.orbActionsEl, handleOrbMenuAction);

  // ----------------------------------------------------------
  // RENDER
  //
  // Single state → DOM synchronization point. Everything that
  // mutates UI state funnels back through here.
  // ----------------------------------------------------------

  function renderUi(): void {
    persistCurrentProject();
    const expanded = isOrbExpanded();

    const activePanelId = getActivePanel();

    const selectedProjectId = getSelectedProjectId();
    let projectName: string | null;
    if (selectedProjectId !== null) {
      projectName = resolveProjectName(selectedProjectId);
    } else {
      projectName = null;
    }

    // The ONLY panel renderer since v0.8 Slice 4: the host
    // reconciles every panel from this same state snapshot. The
    // vanilla coordinator and its wipe-rebuild cycle are gone —
    // entrance animation is owned by FloatingPanelShell (the
    // enter class is hard-coded on its root; panel switches
    // remount it, same-panel renders reconcile it).
    root.render(
      createElement(ReactPanelHost, {
        activePanel: activePanelId,
        backupController,
        projectsController,
        itemsController,
        projects: getProjects(),
        projectName,
        openProject,
        notify: showToast,
        resolveProjectName,
        hasActiveInlineEdit,
        requestRender: renderUi,
        chat,
        pack: {
          project:
            selectedProjectId !== null
              ? (getProjects().find((p) => p.id === selectedProjectId) ?? null)
              : null,
          items: selectedProjectId !== null ? getItems() : [],
          tickedIds: getSelectedItemIds(),
          onUntick: (itemId) => itemsController.toggleSelection(itemId),
          controller: packController,
        },
        welcomeController,
        windowChrome,
        settings: { value: settings, onChange: changeSettings },
      }),
    );

    dom.rootEl.dataset.orbExpanded = String(expanded);

    orbMenu.render({ expanded, projectName });
  }

  // ----------------------------------------------------------
  // ORB MENU ACTIONS (v0.13)
  // ----------------------------------------------------------
  // Every entry is a panel switch (row menus must not survive it)
  // and closes the menu; the window then shows the chosen view.
  /** Where the window opens first: the current project, else the list. */
  function homePanel(): "items" | "projects" {
    return getSelectedProjectId() !== null ? "items" : "projects";
  }

  function handleOrbMenuAction(actionId: OrbMenuActionId): void {
    closeAllRowMenus();
    switch (actionId) {
      case "project": {
        const projectId = getSelectedProjectId();
        if (projectId !== null) openProject(projectId);
        else openPanel("projects");
        break;
      }
      case "workspace":
        openPanel(getLastPanel() ?? homePanel());
        break;
      case "search":
      case "backup":
      case "settings":
        openPanel(actionId);
        break;
      case "pack":
        collapseOrb();
        void packController.insertLastPack();
        break;
      case "compare":
        collapseOrb();
        openCompare();
        break;
    }
    renderUi();
  }

  /**
   * v0.14: open the Compare tab next to this one, with what is in this
   * chat's prompt box (if anything) as the prompt. Nothing is sent
   * here; the user asks from the Compare tab (D16).
   */
  function openCompare(): void {
    const prompt = adapter?.composer()?.innerText.trim() ?? "";
    void chrome.runtime
      .sendMessage({ type: "OPEN_COMPARE", prompt: prompt || undefined } satisfies AiwMessage)
      .catch(() => showToast("Couldn't open Compare. If the extension was just updated, reload this page."));
  }

  // ----------------------------------------------------------
  // CROSS-FEATURE GLUE
  //
  // Bridging features that must not know about each other is the
  // composition root's job — feature and core modules receive
  // these as injected deps instead of importing across siblings.
  // ----------------------------------------------------------
  // Injected into orbHandlers as deps.hasActiveInlineEdit so the
  // core orb module never knows WHICH feature owns the edit.
  // Answered from projectsRenameState instead of a DOM query:
  // the edit mode is now a recorded fact, not an inference from
  // whether an input element happens to exist. Future inline
  // editors extend this predicate, not core.
  function hasActiveInlineEdit(): boolean {
    return getEditingProjectId() !== null;
  }

  /*
  ROW-MENU COORDINATOR. "Only one menu open" WITHIN a feature is
  structural (each menu state is a single variable); ACROSS
  features it is owned HERE — thin glue, because panel
  exclusivity (one activePanel) already prevents two menus from
  being VISIBLE at once. The coordinator's real job is killing
  stale open state. Contract — any feature adding a row menu
  must join all three:
  1. close all menus on every panel switch (toggleFloatingPanel,
     back button, breadcrumb, orb collapse)
  2. reset all menu states on import reload
  3. answer hasOpenRowMenu for the layered outside-click
     dismissal in orbHandlers (first click closes the menu,
     second collapses the orb)
  Members: the projects and items row menus.
*/
  function hasOpenRowMenu(): boolean {
    return getOpenProjectMenuId() !== null || getOpenItemMenu() !== null;
  }

  function closeAllRowMenus(): void {
    closeProjectMenu();
    closeItemMenu();
  }

  // Injected into ReactPanelHost as the resolveProjectName prop so
  // the items feature can label its panel without importing sibling
  // projectsState. Also used by renderUi for the header context.
  function resolveProjectName(projectId: string): string {
    const project = getProjects().find(
      (candidate) => candidate.id === projectId,
    );
    return project ? project.name : "Untitled project";
  }

  /*
  Injected into ReactPanelHost as the search panel's openProject prop. Search result
  rows navigate to a project's Items panel — a workflow the
  projects feature already owns end to end (selectProject: set
  selection, open the items panel, clear item multi-select, load
  items). The narrow function hands search exactly that one door
  instead of the whole projectsController.
*/
  function openProject(projectId: string): void {
    projectsController.selectProject(projectId);
  }

  // Injected into backupController as deps.onImported. The database
  // was fully replaced, so all transient state is stale: reset
  // selection, drafts, rename editing, search query,
  // and panel, then reload projects from storage
  // (projectsController.load re-renders via its onStateChange).
  async function reloadAfterImport(): Promise<void> {
    itemsController.clearSelection();
    resetItemsDraftState();
    resetItemsMenuState();
    resetProjectsDraftState();
    resetProjectsRenameState();
    resetProjectsMenuState();
    resetSearchDraftState();
    resetPackState();
    endTrim();
    setSelectedItemId(null);
    setSelectedProjectId(null);
    openPanel("projects");
    await projectsController.load();
  }

  // Bound to WORKSPACE_CHANGED_EVENT: the shared workspace changed
  // OUTSIDE this tab's UI (another tab, or the legacy migration).
  // Unlike reloadAfterImport this keeps selection, drafts and the
  // open panel; it only refreshes data, and drops the selection if
  // the selected project no longer exists.
  async function reloadAfterExternalChange(): Promise<void> {
    await projectsController.load();

    const selectedProjectId = getSelectedProjectId();
    if (selectedProjectId === null) return;

    const stillExists = getProjects().some(
      (project) => project.id === selectedProjectId,
    );
    if (stillExists) {
      await itemsController.load(selectedProjectId);
    } else {
      setSelectedProjectId(null);
      itemsController.clearSelection();
      renderUi();
    }
  }

  // ----------------------------------------------------------
  // THE CURRENT PROJECT (v0.13)
  // ----------------------------------------------------------
  // The selected project is remembered in chrome.storage.local and
  // shared by every tab: saves go there, the window opens on it, and
  // Alt+Shift+L inserts its pack. persistedProjectId mirrors what is
  // stored; undefined until the stored value has been read, so the
  // first render can't overwrite it with "none".
  let persistedProjectId: string | null | undefined = undefined;

  function projectExists(projectId: string): boolean {
    return getProjects().some((project) => project.id === projectId);
  }

  async function restoreCurrentProject(): Promise<void> {
    let stored: string | null = null;
    try {
      const value = (await chrome.storage.local.get(CURRENT_PROJECT_KEY))[CURRENT_PROJECT_KEY];
      stored = typeof value === "string" ? value : null;
    } catch {
      stored = null;
    }
    persistedProjectId = stored;
    if (stored !== null && getSelectedProjectId() === null && projectExists(stored)) {
      projectsController.restoreProject(stored);
    }
    renderUi();
  }

  function persistCurrentProject(): void {
    if (persistedProjectId === undefined) return; // not read yet
    const selected = getSelectedProjectId();
    if (selected === persistedProjectId) return;
    persistedProjectId = selected;
    const write =
      selected === null
        ? chrome.storage.local.remove(CURRENT_PROJECT_KEY)
        : chrome.storage.local.set({ [CURRENT_PROJECT_KEY]: selected });
    void write.catch(() => {});
  }

  // ----------------------------------------------------------
  // SETTINGS (v0.13): stored in chrome.storage.local, applied to our
  // root (the theme is a data attribute the tokens read), and followed
  // across tabs like the current project.
  // ----------------------------------------------------------
  let settings: Settings = DEFAULT_SETTINGS;

  function applySettings(next: Settings): void {
    settings = next;
    dom.rootEl.dataset.theme = next.theme;
  }
  applySettings(DEFAULT_SETTINGS);

  void chrome.storage.local
    .get(SETTINGS_KEY)
    .then((stored) => {
      applySettings(parseSettings(stored[SETTINGS_KEY]));
      renderUi();
    })
    .catch(() => {});

  function changeSettings(patch: Partial<Settings>): void {
    applySettings(parseSettings({ ...settings, ...patch }));
    renderUi();
    void chrome.storage.local.set({ [SETTINGS_KEY]: settings }).catch(() => {});
  }

  // Another tab changed the current project (or the settings): follow it.
  function handleStorageChange(
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ): void {
    if (area === "local" && SETTINGS_KEY in changes) {
      applySettings(parseSettings(changes[SETTINGS_KEY].newValue));
      renderUi();
    }
    if (area !== "local" || !(CURRENT_PROJECT_KEY in changes)) return;
    const next = changes[CURRENT_PROJECT_KEY].newValue;
    const nextId = typeof next === "string" ? next : null;
    persistedProjectId = nextId;
    if (nextId === getSelectedProjectId()) return;
    if (nextId !== null && projectExists(nextId)) {
      projectsController.restoreProject(nextId);
    } else if (nextId === null) {
      projectsController.deselectProject();
    }
    renderUi();
  }
  chrome.storage.onChanged.addListener(handleStorageChange);

  // ----------------------------------------------------------
  // EVENT BINDINGS (single source of truth for add + remove)
  //
  // One declarative table drives BOTH registration and teardown, so the two
  // can never drift. This matters because the mount manager may init and
  // destroy this controller repeatedly across ChatGPT SPA navigations — any
  // asymmetry would leak a listener on every re-mount.
  //
  // Bindings are contributed by handler modules, plus the one
  // workspace-reload binding below: its handler is cross-feature
  // glue (projects + items), which only this file may own.
  // ----------------------------------------------------------
  const eventBindings: EventBinding[] = [
    ...orbBindings,
    ...keyboardBindings,
    ...(saveOverlay?.bindings ?? []),
    ...(devAdapterCheck?.bindings ?? []),
    [window, "resize", asListener(handleViewportResize)],
    [
      document,
      WORKSPACE_CHANGED_EVENT,
      asListener(() => void reloadAfterExternalChange()),
    ],
  ];

  for (const [target, type, listener, options] of eventBindings) {
    target.addEventListener(type, listener, options);
  }

  // ----------------------------------------------------------
  // INITIAL RENDER + LOAD
  // ----------------------------------------------------------
  renderUi();
  // Then the current project comes back (v0.13), quietly: the window
  // doesn't open. The welcome decides once projects are known.
  void projectsController
    .load()
    .then(async () => {
      await restoreCurrentProject();
      await welcomeController.maybeShow(getProjects());
    });

  // ----------------------------------------------------------
  // CLEANUP
  // ----------------------------------------------------------
  return function destroyFloatingController(): void {
    chrome.storage.onChanged.removeListener(handleStorageChange);
    for (const [target, type, listener, options] of eventBindings) {
      target.removeEventListener(type, listener, options);
    }

    cancelAnimationFrame(resizeFrame);
    root.unmount();
    saveOverlay?.destroy();
    stopHealthMonitor?.();
    devAdapterCheck?.destroy();

    // The auto-backup controller's bus subscription and pagehide
    // listener never entered the bindings table (they are not DOM
    // bindings); stop() is their teardown.
    autoBackupController.stop();
  };
}
