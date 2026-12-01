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
    // The box already held "Existing": appended on a new paragraph.
    expect(execCommand).toHaveBeenCalledWith("insertText", false, "\n\nTyped text");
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

  // ------------------------------------------------------------
  // v0.13: "replace" (owner's request: no manual clearing)
  // ------------------------------------------------------------

  // An editor that pastes over its selection, like the real ones.
  function pasteOverSelection(): void {
    editor.addEventListener("paste", (event) => {
      event.preventDefault();
      const range = document.getSelection()!.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(pastedText(event)));
    });
  }

  it("replace selects everything first, so the paste leaves only the new text", async () => {
    pasteOverSelection();
    expect(await insertIntoEditor(editor, "The pack", "replace")).toBe(true);
    expect(editor.textContent).toBe("The pack");
  });

  it("append adds after what's there, on a new paragraph", async () => {
    pasteOverSelection();
    expect(await insertIntoEditor(editor, "The pack")).toBe(true);
    // Smoke test on all three sites: without the blank line the text
    // started on the draft's own line ("ExistingThe pack").
    expect(editor.textContent).toBe("Existing\n\nThe pack");
  });

  it("a replace into a box that already holds exactly that text succeeds", async () => {
    // Compare: the first paste landed after verification gave up (a
    // hidden tab's slow timers); the retry finds the text already there.
    editor.innerHTML = "<p>The pack</p>";
    pasteOverSelection();
    expect(await insertIntoEditor(editor, "The pack", "replace")).toBe(true);
    expect(editor.textContent).toBe("The pack");
  });

  it("a replace that leaves the old text in place is not success", async () => {
    // This editor ignores the selection and appends anyway.
    editor.addEventListener("paste", (event) => {
      event.preventDefault();
      editor.append(document.createTextNode(pastedText(event)));
    });
    expect(await insertIntoEditor(editor, "The pack", "replace")).toBe(false);
    expect(execCommand).not.toHaveBeenCalled(); // never a second insertion
  });

  // Owner's report (ChatGPT, Claude): replace appended. ProseMirror
  // only learns the selection from `selectionchange`, which the browser
  // fires a moment AFTER the selection changes; a paste sent at once
  // used the old caret. Modelled here: the editor pastes over the
  // selection it last SAW, and sightings arrive asynchronously.
  it("replace waits until a ProseMirror-like editor has seen the selection", async () => {
    // Like ProseMirror: the editor reads the selection ON selectionchange.
    let seen: Range | null = null;
    const onChange = () => {
      const selection = document.getSelection();
      if (selection && selection.rangeCount > 0) seen = selection.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", onChange);
    // Like the browser: selectionchange arrives a moment later.
    const selection = document.getSelection()!;
    const addRange = selection.addRange.bind(selection);
    // Timers are tracked and the spy restored at the end: left behind,
    // later tests kept scheduling these, and one could fire after jsdom
    // was torn down ("document is not defined", flaky in CI).
    const timers: ReturnType<typeof setTimeout>[] = [];
    const spy = vi.spyOn(selection, "addRange").mockImplementation((range: Range) => {
      addRange(range);
      timers.push(setTimeout(() => document.dispatchEvent(new Event("selectionchange")), 10));
    });
    editor.addEventListener("paste", (event) => {
      event.preventDefault();
      const range = seen ?? document.createRange();
      if (!seen) {
        range.selectNodeContents(editor);
        range.collapse(false); // never saw a selection: its old caret, the end
      }
      range.deleteContents();
      range.insertNode(document.createTextNode(pastedText(event)));
    });
    try {
      expect(await insertIntoEditor(editor, "The pack", "replace")).toBe(true);
      expect(editor.textContent).toBe("The pack");
    } finally {
      timers.forEach(clearTimeout);
      spy.mockRestore();
      document.removeEventListener("selectionchange", onChange);
    }
  });
});
