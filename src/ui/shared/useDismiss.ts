// src/ui/shared/useDismiss.ts
// ------------------------------------------------------------
// useDismiss (v0.13): small menus close like menus should
// ------------------------------------------------------------
// While `open`, a pointerdown anywhere outside `ref` (in our UI or on
// the page) or Escape inside it calls `close`. Escape is stopped so
// it doesn't also close the window. composedPath, because our UI is
// in a shadow root and document listeners see retargeted events.
// ------------------------------------------------------------

import { useEffect, type RefObject } from "react";

export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) return;
    const el = ref.current;
    const onPointerDown = (event: PointerEvent) => {
      if (el && !event.composedPath().includes(el)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    el?.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      el?.removeEventListener("keydown", onKeyDown);
    };
  }, [ref, open, close]);
}
