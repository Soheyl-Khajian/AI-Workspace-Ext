// src/ui/shared/FloatingPanelShell.tsx
// ------------------------------------------------------------
// FLOATING PANEL SHELL = THE WORKSPACE WINDOW (v0.13)
// ------------------------------------------------------------
//
// Responsibility:
// - THE frame every panel renders in. Since v0.13 it is a WINDOW:
//   the user moves it (drag the header; double-click it to put it
//   back) and resizes it (left, right and bottom edges, both bottom
//   corners). Its geometry lives in core/windowGeometry and is
//   remembered per site through the WindowChromeContext.
// - children fill the scrolling body; pinned renders between the
//   header and the body, footer after the body, both OUTSIDE the
//   scroll region
// - header slots: onBackClick renders the back button, context the
//   breadcrumb (clickable when onContextClick is given),
//   headerActions renders after the title; the close button is
//   always last
//
// IMPORTANT RULES:
// - the enter class is STATIC: React creates this node once per
//   mount, so the (fade) entrance plays on open and is never re-run
//   by a re-render
// - moving and resizing write the element's style directly while
//   the pointer moves and commit ONCE on release: no React render
//   per mouse move (performance rule)
// - a panel takes keyboard focus when it opens (v0.12.1), so keys
//   like Escape reach our UI instead of the site behind it
// - onClick is forwarded to the panel element and nothing more
// ------------------------------------------------------------
import { useContext, useEffect, useRef } from "react";
import type { MouseEventHandler, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { Icon } from "./icons";
import { WindowChromeContext } from "./windowChrome";
import {
  clampGeometry,
  getGeometry,
  resizeGeometry,
  type Edge,
  type Geometry,
} from "../core/windowGeometry";

// ------------------------------------------------------------
// CONTEXT CONTRACT
// ------------------------------------------------------------
// The breadcrumb class is a behavior hook: tests and styles address
// it by name.

export type PanelContext = { label: string; muted?: boolean };

export const PANEL_SHELL_CONTEXT_CLASS = "aiw-panel-context";
export const PANEL_SHELL_CONTEXT_SELECTOR = `.${PANEL_SHELL_CONTEXT_CLASS}`;

type Props = {
  title: string;
  context?: PanelContext;
  onContextClick?: () => void;
  onBackClick?: () => void;
  headerActions?: ReactNode;
  /** v0.13: replaces the visible title (e.g. the project switcher);
      the title stays as the window's accessible heading. */
  leading?: ReactNode;
  bodyClassName?: string;
  pinned?: ReactNode;
  footer?: ReactNode;
  onClick?: MouseEventHandler<HTMLElement>;
  children: ReactNode;
};

const RESIZE_EDGES: Edge[] = ["e", "w", "s", "se", "sw"];

function applyGeometry(el: HTMLElement, g: Geometry): void {
  el.style.left = `${g.x}px`;
  el.style.top = `${g.y}px`;
  el.style.width = `${g.w}px`;
  el.style.height = `${g.h}px`;
}

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

export function FloatingPanelShell({
  title,
  context,
  onContextClick,
  onBackClick,
  headerActions,
  leading,
  bodyClassName,
  pinned,
  footer,
  onClick,
  children,
}: Props) {
  const chrome = useContext(WindowChromeContext);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const root = section.getRootNode() as Document | ShadowRoot;
    if (!section.contains(root.activeElement)) section.focus({ preventScroll: true });
  }, []);

  // One pointer gesture (move or resize): follow the pointer by
  // writing the element's style, commit on release.
  function startGesture(
    event: ReactPointerEvent<HTMLElement>,
    next: (start: Geometry, dx: number, dy: number) => Geometry,
  ): void {
    const section = sectionRef.current;
    if (!section || event.button !== 0) return;
    event.preventDefault();
    const start = getGeometry();
    const x0 = event.clientX;
    const y0 = event.clientY;
    let latest = start;
    section.classList.add("aiw-window--gesture");

    // On the WINDOW, capture phase: the pointer leaves the handle as
    // soon as it moves (and pointer capture proved unreliable on the
    // live sites), so the handle can't be the one listening.
    const move = (e: PointerEvent) => {
      latest = clampGeometry(next(start, e.clientX - x0, e.clientY - y0), viewport());
      applyGeometry(section, latest);
    };
    const end = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      section.classList.remove("aiw-window--gesture");
      if (latest !== start) chrome.commitGeometry(latest);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
  }

  function handleHeaderPointerDown(event: ReactPointerEvent<HTMLElement>): void {
    // Buttons, fields and dropdowns in the header keep their own clicks.
    if ((event.target as Element).closest("button, a, input, textarea, select, [data-no-drag]")) {
      return;
    }
    startGesture(event, (start, dx, dy) => ({ ...start, x: start.x + dx, y: start.y + dy }));
  }

  const g = getGeometry();

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-label={title}
      className="aiw-floating-panel aiw-window aiw-floating-panel--enter"
      style={{ left: g.x, top: g.y, width: g.w, height: g.h }}
      onClick={onClick}
    >
      <header
        className="aiw-floating-panel__header"
        title="Drag to move · double-click to reset"
        onPointerDown={handleHeaderPointerDown}
        onDoubleClick={(event) => {
          if ((event.target as Element).closest("button, a, input, [data-no-drag]")) return;
          chrome.resetGeometry();
        }}
      >
        {onBackClick && (
          <button
            type="button"
            className="aiw-panel-back-button"
            aria-label="Back"
            onClick={onBackClick}
          >
            <Icon name="back" />
          </button>
        )}
        {context && (
          <>
            <button
              className={
                context.muted
                  ? `${PANEL_SHELL_CONTEXT_CLASS} ${PANEL_SHELL_CONTEXT_CLASS}--muted`
                  : PANEL_SHELL_CONTEXT_CLASS
              }
              type="button"
              onClick={onContextClick}
            >
              {context.label}
            </button>
            <span className={`${PANEL_SHELL_CONTEXT_CLASS}-separator`}>
              <Icon name="chevronRight" size={14} />
            </span>
          </>
        )}
        {leading}
        <h2
          className={
            leading
              ? "aiw-floating-panel__title aiw-floating-panel__title--hidden"
              : "aiw-floating-panel__title"
          }
        >
          {title}
        </h2>
        <div className="aiw-window__header-actions">{headerActions}</div>
        <button
          type="button"
          className="aiw-window__close"
          aria-label="Close"
          onClick={() => chrome.close()}
        >
          <Icon name="close" />
        </button>
      </header>
      {pinned}
      <div
        className={
          bodyClassName
            ? `aiw-floating-panel__body ${bodyClassName}`
            : "aiw-floating-panel__body"
        }
      >
        {children}
      </div>
      {footer}
      {RESIZE_EDGES.map((edge) => (
        <div
          key={edge}
          aria-hidden="true"
          className={`aiw-window__resize aiw-window__resize--${edge}`}
          onPointerDown={(event) =>
            startGesture(event, (start, dx, dy) => resizeGeometry(start, edge, dx, dy))
          }
        />
      ))}
    </section>
  );
}
