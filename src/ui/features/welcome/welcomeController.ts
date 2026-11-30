// src/ui/features/welcome/welcomeController.ts
// ------------------------------------------------------------
// FIRST-RUN WELCOME (v0.12)
// ------------------------------------------------------------
//
// Responsibility:
// - decide whether to show the welcome: ONLY when the workspace has
//   no projects AND the welcome has never been shown (agreed in the
//   v0.12 design; existing users never see it unasked)
// - mark it as seen the moment it's shown, so closing it any way
//   (Escape, the orb) never brings it back on the next page
// - create the optional sample project: instructions, two pinned
//   notes and one snippet, so the pack bar shows a real pack and can be
//   tried straight away. Ordinary data; delete it like any project.
//
// IMPORTANT:
// - every outside effect is injected (flag storage, opening panels),
//   so the rules are tested without chrome.* or a DOM
// ------------------------------------------------------------

import type { Project } from "../../../models/project";
import {
  createItem,
  createProject,
  setItemPinned,
  setProjectInstructions,
} from "../../../storage";
import { toErrorMessage } from "../../shared/toErrorMessage";

export const SAMPLE_PROJECT = {
  name: "Sample: weekend in Lisbon",
  instructions:
    "You're helping me plan a three-day weekend in Lisbon in May. Keep answers short and practical, with prices in euros.",
  pinned: [
    {
      title: "Trip basics",
      content:
        "Dates: 16–18 May. Budget: €600 in total. Travelling with one friend. We like food, walking and viewpoints, not museums.",
    },
    {
      title: "Must-dos",
      content: "- Pastéis de nata in Belém\n- Sunset at a miradouro\n- Maybe a day trip to Sintra",
    },
  ],
  extra: {
    title: "A saved reply (example)",
    content:
      "This is what a reply saved from a chat looks like. Select it in the Items list to add it to a pack, or delete it.",
  },
};

export type WelcomeDependencies = {
  hasBeenShown: () => Promise<boolean>;
  markShown: () => Promise<void>;
  showWelcome: () => void;
  close: () => void;
  /** Reload the projects list (so the new sample project is known). */
  reloadProjects: () => Promise<void>;
  openProject: (projectId: string) => void;
  notify: (message: string) => void;
};

export type WelcomeController = {
  /** Call after projects have loaded. Shows the welcome if it should. */
  maybeShow: (projects: Project[]) => Promise<void>;
  createSampleProject: () => Promise<void>;
  startEmpty: () => void;
};

export function createWelcomeController(deps: WelcomeDependencies): WelcomeController {
  async function maybeShow(projects: Project[]): Promise<void> {
    try {
      if (projects.length > 0) return;
      if (await deps.hasBeenShown()) return;
      await deps.markShown();
      deps.showWelcome();
    } catch {
      // A welcome that can't show must never break the orb.
    }
  }

  async function createSampleProject(): Promise<void> {
    try {
      const project = await createProject(SAMPLE_PROJECT.name);
      await setProjectInstructions(project.id, SAMPLE_PROJECT.instructions);
      for (const note of SAMPLE_PROJECT.pinned) {
        const item = await createItem(project.id, "note", note.title, note.content, {
          createdFrom: "manual",
        });
        await setItemPinned(item.id, true);
      }
      await createItem(
        project.id,
        "snippet",
        SAMPLE_PROJECT.extra.title,
        SAMPLE_PROJECT.extra.content,
        { createdFrom: "manual" },
      );
      // Reload BEFORE opening: the pack view and breadcrumb look the
      // project up in the loaded list (found live: without this the
      // pack view said "Select a project first").
      await deps.reloadProjects();
      deps.openProject(project.id);
      deps.notify("Sample project ready: its context pack is at the bottom of the window");
    } catch (error) {
      deps.notify(toErrorMessage(error, "Couldn't create the sample project."));
    }
  }

  function startEmpty(): void {
    deps.close();
  }

  return { maybeShow, createSampleProject, startEmpty };
}
