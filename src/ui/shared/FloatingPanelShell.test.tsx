// src/ui/shared/FloatingPanelShell.test.tsx
/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { FloatingPanelShell } from "./FloatingPanelShell";
import { WindowChromeContext, type WindowChrome } from "./windowChrome";
import { getGeometry, resetGeometryState } from "../core/windowGeometry";
import { PANEL_SHELL_CONTEXT_SELECTOR } from "./FloatingPanelShell";

describe("FloatingPanelShell", () => {
  afterEach(cleanup);

  it("renders the title as the panel heading", () => {
    render(<FloatingPanelShell title="Backup">content</FloatingPanelShell>);

    expect(screen.getByRole("heading", { name: "Backup" })).not.toBeNull();
  });

  it("renders children inside the panel body", () => {
    const { container } = render(
      <FloatingPanelShell title="Backup">
        <p>hello body</p>
      </FloatingPanelShell>,
    );

    const bodyEl = container.querySelector(".aiw-floating-panel__body");
    expect(bodyEl?.textContent).toBe("hello body");
  });

  it("renders no context segment without a context", () => {
    const { container } = render(
      <FloatingPanelShell title="Backup">content</FloatingPanelShell>,
    );

    expect(container.querySelector(PANEL_SHELL_CONTEXT_SELECTOR)).toBeNull();
  });

  it("renders the context button and separator when a context is given", () => {
    render(
      <FloatingPanelShell title="Items" context={{ label: "My project" }}>
        content
      </FloatingPanelShell>,
    );

    expect(screen.getByRole("button", { name: "My project" })).not.toBeNull();
  });

  it("marks a muted context with the muted modifier class", () => {
    render(
      <FloatingPanelShell
        title="Items"
        context={{ label: "Select a project", muted: true }}
      >
        content
      </FloatingPanelShell>,
    );

    const buttonEl = screen.getByRole("button", { name: "Select a project" });
    expect(buttonEl.classList.contains("aiw-panel-context--muted")).toBe(true);
  });

  it("renders pinned content between the header and the body", () => {
    const { container } = render(
      <FloatingPanelShell
        title="Search"
        pinned={<div className="pinned-probe" />}
      >
        content
      </FloatingPanelShell>,
    );

    const panelEl = container.querySelector(".aiw-floating-panel");
    // (resize handles are also children since v0.13; not content)
    const childClasses = Array.from(panelEl?.children ?? [])
      .map((child) => child.className)
      .filter((name) => !String(name).startsWith("aiw-window__resize"));
    expect(childClasses).toEqual([
      "aiw-floating-panel__header",
      "pinned-probe",
      "aiw-floating-panel__body",
    ]);
  });

  it("renders footer content after the body", () => {
    const { container } = render(
      <FloatingPanelShell
        title="Projects"
        footer={<div className="footer-probe" />}
      >
        content
      </FloatingPanelShell>,
    );
    const panelEl = container.querySelector(".aiw-floating-panel");
    // (resize handles are also children since v0.13; not content)
    const childClasses = Array.from(panelEl?.children ?? [])
      .map((child) => child.className)
      .filter((name) => !String(name).startsWith("aiw-window__resize"));
    expect(childClasses).toEqual([
      "aiw-floating-panel__header",
      "aiw-floating-panel__body",
      "footer-probe",
    ]);
  });

  it("forwards panel clicks to onClick", () => {
    const onClick = vi.fn();
    render(
      <FloatingPanelShell title="Projects" onClick={onClick}>
        content
      </FloatingPanelShell>,
    );
    fireEvent.click(screen.getByRole("heading", { name: "Projects" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders the back button only when onBackClick is given, and forwards clicks", () => {
    const onBackClick = vi.fn();
    const { container, rerender } = render(
      <FloatingPanelShell title="Items">content</FloatingPanelShell>,
    );
    expect(container.querySelector(".aiw-panel-back-button")).toBeNull();

    rerender(
      <FloatingPanelShell title="Items" onBackClick={onBackClick}>
        content
      </FloatingPanelShell>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBackClick).toHaveBeenCalledTimes(1);
  });

  it("forwards breadcrumb clicks to onContextClick", () => {
    const onContextClick = vi.fn();
    render(
      <FloatingPanelShell
        title="Items"
        context={{ label: "Alpha", muted: false }}
        onContextClick={onContextClick}
      >
        content
      </FloatingPanelShell>,
    );
    fireEvent.click(screen.getByText("Alpha"));
    expect(onContextClick).toHaveBeenCalledTimes(1);
  });

  it("renders headerActions inside the header", () => {
    const { container } = render(
      <FloatingPanelShell
        title="Items"
        headerActions={<div className="actions-probe" />}
      >
        content
      </FloatingPanelShell>,
    );
    const headerEl = container.querySelector(".aiw-floating-panel__header");
    expect(headerEl?.querySelector(".actions-probe")).not.toBeNull();
  });

  it("appends bodyClassName to the body class", () => {
    const { container } = render(
      <FloatingPanelShell
        title="Items"
        bodyClassName="aiw-floating-panel__body--split"
      >
        content
      </FloatingPanelShell>,
    );
    const bodyEl = container.querySelector(".aiw-floating-panel__body");
    expect(bodyEl?.classList.contains("aiw-floating-panel__body--split")).toBe(
      true,
    );
  });

  // v0.12.1: so Escape reaches our UI, not the site behind it.
  it("takes keyboard focus when it opens", () => {
    const { container } = render(<FloatingPanelShell title="T">body</FloatingPanelShell>);
    expect(document.activeElement).toBe(container.querySelector(".aiw-floating-panel"));
  });

  it("leaves focus alone if something inside already has it", () => {
    function WithInput() {
      return (
        <FloatingPanelShell title="T">
          <input autoFocus className="inner" />
        </FloatingPanelShell>
      );
    }
    const { container } = render(<WithInput />);
    expect(document.activeElement).toBe(container.querySelector(".inner"));
  });

  // ------------------------------------------------------------
  // v0.13: the window
  // ------------------------------------------------------------

  function withChrome(chrome: Partial<WindowChrome>, node: ReactNode) {
    return (
      <WindowChromeContext.Provider
        value={{ close: vi.fn(), commitGeometry: vi.fn(), resetGeometry: vi.fn(), ...chrome }}
      >
        {node}
      </WindowChromeContext.Provider>
    );
  }

  it("closes the window from its close button", () => {
    const close = vi.fn();
    render(withChrome({ close }, <FloatingPanelShell title="T">x</FloatingPanelShell>));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(close).toHaveBeenCalledOnce();
  });

  it("moves when the header is dragged, and commits once on release", () => {
    resetGeometryState();
    const commitGeometry = vi.fn();
    const { container } = render(
      withChrome({ commitGeometry }, <FloatingPanelShell title="T">x</FloatingPanelShell>),
    );
    const header = container.querySelector(".aiw-floating-panel__header")!;
    const before = getGeometry();
    fireEvent.pointerDown(header, { button: 0, clientX: 500, clientY: 100, pointerId: 1 });
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 400, clientY: 160 }));
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 380, clientY: 170 }));
    expect(commitGeometry).not.toHaveBeenCalled();
    window.dispatchEvent(new MouseEvent("pointerup"));
    expect(commitGeometry).toHaveBeenCalledOnce();
    expect(commitGeometry.mock.calls[0][0]).toMatchObject({ x: before.x - 120, y: before.y + 70 });
  });

  it("resizes from the bottom-right corner", () => {
    resetGeometryState();
    const commitGeometry = vi.fn();
    const { container } = render(
      withChrome({ commitGeometry }, <FloatingPanelShell title="T">x</FloatingPanelShell>),
    );
    const corner = container.querySelector(".aiw-window__resize--se")!;
    const before = getGeometry();
    fireEvent.pointerDown(corner, { button: 0, clientX: 0, clientY: 0, pointerId: 1 });
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: -40, clientY: -30 }));
    window.dispatchEvent(new MouseEvent("pointerup"));
    expect(commitGeometry.mock.calls[0][0]).toMatchObject({ w: before.w - 40, h: before.h - 30 });
  });

  it("doesn't start a move from a header button", () => {
    const commitGeometry = vi.fn();
    render(withChrome({ commitGeometry }, <FloatingPanelShell title="T">x</FloatingPanelShell>));
    const close = screen.getByRole("button", { name: "Close" });
    fireEvent.pointerDown(close, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 100, clientY: 100, bubbles: true }));
    window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    expect(commitGeometry).not.toHaveBeenCalled();
  });

  it("double-clicking the header puts the window back", () => {
    const resetGeometry = vi.fn();
    const { container } = render(
      withChrome({ resetGeometry }, <FloatingPanelShell title="T">x</FloatingPanelShell>),
    );
    fireEvent.doubleClick(container.querySelector(".aiw-floating-panel__title")!);
    expect(resetGeometry).toHaveBeenCalledOnce();
  });
});
