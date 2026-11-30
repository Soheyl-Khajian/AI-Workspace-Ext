// src/ui/shared/confirmDialog.test.ts
/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { answerOpenConfirm, confirmDialog } from "./confirmDialog";

afterEach(() => {
  answerOpenConfirm(false);
  document.body.innerHTML = "";
});

const buttons = () => Array.from(document.querySelectorAll<HTMLButtonElement>(".aiw-confirm button"));
const key = (k: string) =>
  document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

describe("confirmDialog", () => {
  it("shows the question with Cancel and a red confirm, focused", () => {
    void confirmDialog({ title: "Delete?", message: "Gone for good.", confirmLabel: "Delete", danger: true });
    expect(document.querySelector(".aiw-confirm")!.textContent).toContain("Gone for good.");
    expect(buttons().map((b) => b.textContent)).toEqual(["Cancel", "Delete"]);
    expect(buttons()[1].className).toContain("danger");
    expect(document.activeElement).toBe(buttons()[1]);
  });

  it("resolves true on confirm and false on Cancel, removing itself", async () => {
    const yes = confirmDialog({ message: "A" });
    buttons()[1].click();
    expect(await yes).toBe(true);
    const no = confirmDialog({ message: "B" });
    buttons()[0].click();
    expect(await no).toBe(false);
    expect(document.querySelector(".aiw-confirm")).toBeNull();
  });

  it("Enter confirms; Escape cancels without reaching the page", async () => {
    const yes = confirmDialog({ message: "A" });
    key("Enter");
    expect(await yes).toBe(true);
    const page = vi.fn();
    document.addEventListener("keydown", page);
    const no = confirmDialog({ message: "B" });
    key("Escape");
    expect(await no).toBe(false);
    expect(page).not.toHaveBeenCalled();
    document.removeEventListener("keydown", page);
  });

  it("a click on the backdrop cancels", async () => {
    const no = confirmDialog({ message: "A" });
    document.querySelector(".aiw-confirm-backdrop")!.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(await no).toBe(false);
  });

  it("only one at a time: a new question answers the old one 'no'", async () => {
    const first = confirmDialog({ message: "A" });
    void confirmDialog({ message: "B" });
    expect(await first).toBe(false);
    expect(document.querySelectorAll(".aiw-confirm")).toHaveLength(1);
  });
});
