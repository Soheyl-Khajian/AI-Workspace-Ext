// src/sites/insertIntoEditor.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// PROMPT-BOX INSERTION — DECISION RULES
// ------------------------------------------------------------
// jsdom has no real rich-text editor, so each test plays one: an
// editor that handles paste, one that ignores it, one that swallows
// it. What's pinned is the decision sequence, including the rule
// that a handled-but-invisible paste is NEVER followed by a second
// insertion (that would duplicate the text). Real-editor behaviour
// is verified in Chrome.
// ------------------------------------------------------------

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertIntoEditor } from "./insertIntoEditor";

let editor: HTMLDivElement;
let execCommand: ReturnType<typeof vi.fn>;

beforeEach(() => {
  editor = document.createElement("div");
  editor.contentEditable = "true";
  editor.innerHTML = "<p>Existing</p>";
  document.body.append(editor);
  execCommand = vi.fn(() => false);
  document.execCommand = execCommand as unknown as typeof document.execCommand;
});

afterEach(() => {
  document.body.innerHTML = "";
});

const pastedText = (event: Event) =>
  (event as ClipboardEvent).clipboardData?.getData("text/plain") ?? "";

describe("insertIntoEditor", () => {
  it("inserts through paste when the editor handles it", async () => {
    editor.addEventListener("paste", (event) => {
      event.preventDefault();
      editor.append(document.createTextNode(pastedText(event)));
    });

    expect(await insertIntoEditor(editor, "Line one\nLine two")).toBe(true);
    expect(editor.textContent).toContain("Line one\nLine two");
    expect(execCommand).not.toHaveBeenCalled();
  });

  // Regression (found on live Gemini): Quill and ProseMirror render
  // each pasted line as its own <p>, so textContent loses the line
  // breaks. That must still count as inserted.
  it("recognises text that the editor split into one paragraph per line", async () => {
    editor.addEventListener("paste", (event) => {
      event.preventDefault();
      for (const line of pastedText(event).split("\n")) {
        const p = document.createElement("p");
        p.textContent = line;
        editor.append(p);
      }
    });

    expect(await insertIntoEditor(editor, "```python\ndef f():\n    pass\n```")).toBe(true);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("falls back to simulated typing when nothing handles the paste", async () => {
    execCommand.mockImplementation((_cmd: string, _ui: boolean, value: string) => {
      editor.append(document.createTextNode(value));
      return true;
    });

    expect(await insertIntoEditor(editor, "Typed text")).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("insertText", false, "Typed text");
  });

  it("never inserts twice when the paste was handled but nothing appeared", async () => {
    editor.addEventListener("paste", (event) => event.preventDefault());

    expect(await insertIntoEditor(editor, "Swallowed")).toBe(false);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("reports failure when neither route changes the editor", async () => {
    expect(await insertIntoEditor(editor, "Nothing happens")).toBe(false);
  });

  it("does nothing for empty text", async () => {
    expect(await insertIntoEditor(editor, "   ")).toBe(false);
    expect(execCommand).not.toHaveBeenCalled();
  });
});
