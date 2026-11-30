// src/ui/shared/confirmDialog.ts
// ------------------------------------------------------------
// CONFIRM DIALOG (v0.13): our own, never the browser's
// ------------------------------------------------------------
//
// Responsibility:
// - ask a yes/no question in OUR UI (the browser's confirm() looked
//   like the site's and blocked the page): a message, a Cancel and a
//   confirm button (red for destructive actions)
// - resolve true on confirm, false on Cancel / Escape / backdrop
//
// IMPORTANT:
// - plain DOM in the floating root (like the toast), so controllers
//   and React panels can both await it
// - ONE dialog at a time: asking again answers the open one "false"
// - keyboard: focus starts on the confirm button; Enter confirms,
//   Escape cancels (and is stopped, so it doesn't close the window)
// ------------------------------------------------------------

import { getFloatingRoot } from "./floatingHost";

export type ConfirmOptions = {
  message: string;
  /** A short heading above the message. */
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button: deleting, replacing data. */
  danger?: boolean;
};

let closeOpen: ((answer: boolean) => void) | null = null;

export function confirmDialog(options: ConfirmOptions, root?: HTMLElement | null): Promise<boolean> {
  // (No floating root only in tests: the body stands in.)
  const rootEl = root ?? getFloatingRoot() ?? document.body;
  closeOpen?.(false);

  return new Promise<boolean>((resolve) => {
    const doc = rootEl.ownerDocument;
    const backdrop = doc.createElement("div");
    backdrop.className = "aiw-confirm-backdrop";

    const dialog = doc.createElement("div");
    dialog.className = "aiw-confirm";
    dialog.setAttribute("role", "alertdialog");
    dialog.setAttribute("aria-modal", "true");

    if (options.title) {
      const title = doc.createElement("h2");
      title.className = "aiw-confirm__title";
      title.textContent = options.title;
      dialog.append(title);
      dialog.setAttribute("aria-label", options.title);
    }
    const message = doc.createElement("p");
    message.className = "aiw-confirm__message";
    message.textContent = options.message;
    dialog.append(message);

    const actions = doc.createElement("div");
    actions.className = "aiw-confirm__actions";
    const cancel = doc.createElement("button");
    cancel.type = "button";
    cancel.className = "aiw-button";
    cancel.textContent = options.cancelLabel ?? "Cancel";
    const ok = doc.createElement("button");
    ok.type = "button";
    ok.className = options.danger
      ? "aiw-button aiw-button--danger-solid"
      : "aiw-button aiw-button--primary";
    ok.textContent = options.confirmLabel ?? "OK";
    actions.append(cancel, ok);
    dialog.append(actions);
    backdrop.append(dialog);

    function finish(answer: boolean): void {
      if (closeOpen !== finish) return;
      closeOpen = null;
      backdrop.remove();
      resolve(answer);
    }
    closeOpen = finish;

    cancel.addEventListener("click", () => finish(false));
    ok.addEventListener("click", () => finish(true));
    backdrop.addEventListener("pointerdown", (event) => {
      if (event.target === backdrop) finish(false);
    });
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        finish(false);
      } else if (event.key === "Enter" && event.target !== cancel) {
        event.preventDefault();
        finish(true);
      }
    });

    rootEl.append(backdrop);
    ok.focus();
  });
}

/** Test seam: answer an open dialog. */
export function answerOpenConfirm(answer: boolean): void {
  closeOpen?.(answer);
}
