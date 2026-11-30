// src/ui/features/items/ProjectSwitcher.test.tsx
/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProjectSwitcher } from "./ProjectSwitcher";

const projects = [
  { id: "p1", name: "Website redesign", createdAt: 1 },
  { id: "p2", name: "Inbox", createdAt: 2 },
  { id: "p3", name: "Thesis", createdAt: 3 },
];

function setup() {
  const props = {
    onSelect: vi.fn(),
    onNewProject: vi.fn(),
    onManage: vi.fn(),
  };
  const view = render(
    <ProjectSwitcher projects={projects} currentId="p1" currentName="Website redesign" {...props} />,
  );
  return { ...props, view };
}

afterEach(cleanup);

const open = () => fireEvent.click(screen.getByRole("button", { name: /Website redesign/ }));

describe("ProjectSwitcher", () => {
  it("shows the current project and lists projects with it ticked", () => {
    setup();
    open();
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Website redesign", "Inbox", "Thesis"]);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
  });

  it("picks a project and closes", () => {
    const { onSelect } = setup();
    open();
    fireEvent.click(screen.getByRole("option", { name: "Thesis" }));
    expect(onSelect).toHaveBeenCalledWith("p3");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("finds a project by typing; Enter picks the first match", () => {
    const { onSelect } = setup();
    open();
    const input = screen.getByRole("textbox", { name: "Find a project" });
    fireEvent.change(input, { target: { value: "the" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Thesis"]);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("p3");
  });

  it("offers New project and Manage projects", () => {
    const { onNewProject, onManage } = setup();
    open();
    fireEvent.click(screen.getByText("New project…"));
    expect(onNewProject).toHaveBeenCalledOnce();
    open();
    fireEvent.click(screen.getByText("Manage projects"));
    expect(onManage).toHaveBeenCalledOnce();
  });

  it("Escape closes the dropdown without reaching the window", () => {
    setup();
    open();
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    document.removeEventListener("keydown", outer);
  });

  it("closes on a click outside", () => {
    setup();
    open();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
