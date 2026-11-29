// src/ui/features/welcome/welcomeController.test.ts
// The welcome's rules, and the sample project against real
// (in-process) storage.

import { beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { listItemsByProject, listProjects } from "../../../storage";
import { SAMPLE_PROJECT, createWelcomeController } from "./welcomeController";

function setup(shown = false) {
  let wasShown = shown;
  const deps = {
    hasBeenShown: vi.fn(async () => wasShown),
    markShown: vi.fn(async () => {
      wasShown = true;
    }),
    showWelcome: vi.fn(),
    close: vi.fn(),
    reloadProjects: vi.fn(async () => {}),
    openProject: vi.fn(),
    notify: vi.fn(),
  };
  return { deps, welcome: createWelcomeController(deps) };
}

beforeEach(() => {
  indexedDB = new IDBFactory();
});

describe("maybeShow", () => {
  it("shows once on an empty workspace, and marks it shown first", async () => {
    const { deps, welcome } = setup();
    await welcome.maybeShow([]);
    expect(deps.markShown).toHaveBeenCalled();
    expect(deps.showWelcome).toHaveBeenCalledOnce();

    await welcome.maybeShow([]);
    expect(deps.showWelcome).toHaveBeenCalledOnce();
  });

  it("never shows when the workspace has projects (existing users)", async () => {
    const { deps, welcome } = setup();
    await welcome.maybeShow([{ id: "p", name: "Mine", createdAt: 1 }]);
    expect(deps.showWelcome).not.toHaveBeenCalled();
    expect(deps.markShown).not.toHaveBeenCalled();
  });

  it("never throws, even if the flag can't be read", async () => {
    const { deps, welcome } = setup();
    deps.hasBeenShown.mockRejectedValue(new Error("storage"));
    await expect(welcome.maybeShow([])).resolves.toBeUndefined();
    expect(deps.showWelcome).not.toHaveBeenCalled();
  });
});

describe("createSampleProject", () => {
  it("creates instructions, two pinned notes and a snippet, then opens it", async () => {
    const { deps, welcome } = setup();
    await welcome.createSampleProject();

    const [project] = await listProjects();
    expect(project.name).toBe(SAMPLE_PROJECT.name);
    expect(project.instructions).toBe(SAMPLE_PROJECT.instructions);
    const items = await listItemsByProject(project.id);
    expect(items.filter((i) => i.pinned).map((i) => i.title).sort()).toEqual(["Must-dos", "Trip basics"]);
    expect(items.find((i) => !i.pinned)?.type).toBe("snippet");
    expect(deps.openProject).toHaveBeenCalledWith(project.id);
    // Regression (found live): projects are reloaded BEFORE opening.
    expect(deps.reloadProjects.mock.invocationCallOrder[0]).toBeLessThan(
      deps.openProject.mock.invocationCallOrder[0],
    );
  });
});

describe("startEmpty", () => {
  it("just closes the welcome", () => {
    const { deps, welcome } = setup();
    welcome.startEmpty();
    expect(deps.close).toHaveBeenCalled();
  });
});
