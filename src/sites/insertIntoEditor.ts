// src/sites/insertIntoEditor.ts
// ------------------------------------------------------------
// INSERT TEXT INTO A CHAT SITE'S PROMPT BOX
// ------------------------------------------------------------
//
// The prompt boxes are rich-text editors (ProseMirror on ChatGPT,
// Claude's own editor, Quill on Gemini). Setting .value or innerHTML
// does nothing useful: the editor keeps its own model of the text
// and overwrites the DOM. Text has to go in through the editor's own
// input handling:
//
// 1. focus the editor with the caret at the end
// 2. dispatch a synthetic `paste` carrying text/plain. All three
//    editors handle paste and keep line breaks.
// 3. only if NO editor code handled the paste (not defaultPrevented):
//    document.execCommand("insertText"), i.e. simulated typing
// 4. verify the text actually appeared; never report success when
//    nothing changed
//
// If the paste WAS handled but the text never appeared, step 3 is
// skipped on purpose: the editor may still be applying it, and a
// second insertion would duplicate the text. The caller falls back
// to the clipboard instead.
// ------------------------------------------------------------

const VERIFY_TIMEOUT_MS = 500;
// v0.14 (Compare): in a hidden tab Chrome runs timers about once a
// second, and some editors (Gemini's Quill) apply a paste on a timer;
// 500 ms ended before the text landed. Hidden tabs get longer.
const HIDDEN_VERIFY_TIMEOUT_MS = 4000;
const VERIFY_INTERVAL_MS = 25;

// Compare with ALL whitespace removed: editors render each line as its
// own <p>, so the editor's textContent has no line breaks at all
// ("```pythondef f():"). Found on live Gemini (Quill).
const normalize = (text: string) => text.replace(/\s+/g, "");

function placeCaretAtEnd(editor: HTMLElement): void {
  editor.focus();
  const selection = editor.ownerDocument.getSelection();
  if (!selection) return;
  const range = editor.ownerDocument.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

function makePasteEvent(text: string): Event {
  // DataTransfer/ClipboardEvent exist in Chrome; the fallback keeps
  // the same shape for environments without them (tests).
  if (typeof DataTransfer === "function" && typeof ClipboardEvent === "function") {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    return new ClipboardEvent("paste", {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
    });
  }
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: { getData: (type: string) => (type === "text/plain" ? text : "") },
  });
  return event;
}

/** v0.13: select everything in the box, so a paste replaces it. */
function selectAll(editor: HTMLElement): void {
  editor.focus();
  const selection = editor.ownerDocument.getSelection();
  if (!selection) return;
  const range = editor.ownerDocument.createRange();
  range.selectNodeContents(editor);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * Wait until the editor has seen a selection we just set. ProseMirror
 * (ChatGPT, Claude) reads the page's selection only on the
 * `selectionchange` event, which arrives a moment later; a paste
 * dispatched before that lands at its OLD caret, i.e. appended
 * (owner's report, reproduced against real ProseMirror). Quill
 * (Gemini) reads it at paste time, so the wait is harmless there.
 */
function selectionSettled(doc: Document, maxMs = 120): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      doc.removeEventListener("selectionchange", done);
      clearTimeout(timer);
      // The editor's own listener ran first (it was added earlier).
      setTimeout(resolve, 0);
    };
    const timer = setTimeout(done, maxMs);
    doc.addEventListener("selectionchange", done);
  });
}

async function landed(
  editor: HTMLElement,
  before: string,
  text: string,
  replacing = false,
): Promise<boolean> {
  // A long text may be shown abbreviated or wrapped; its opening is
  // enough to prove it went in.
  const probe = normalize(text).slice(0, 80);
  const hidden = editor.ownerDocument.visibilityState === "hidden";
  const deadline = Date.now() + (hidden ? HIDDEN_VERIFY_TIMEOUT_MS : VERIFY_TIMEOUT_MS);
  for (;;) {
    const now = normalize(editor.textContent ?? "");
    // Replacing: the old text must be gone too (unless the new text
    // itself contains it).
    const oldGone =
      !replacing || before === "" || normalize(text).includes(before) || !now.includes(before);
    // Already exactly the text (a Compare retry after a paste that
    // landed late in a hidden tab, live Dec 2026): done, though
    // nothing changed.
    const changed = now !== before || (replacing && now === normalize(text));
    if (changed && now.includes(probe) && oldGone) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, VERIFY_INTERVAL_MS));
  }
}

/**
 * "append" (default) adds at the end of what's there, after a blank
 * line when the box already has text (smoke test 2026-12-01: without
 * it the text started on the draft's own line on every site). "replace"
 * (v0.13) selects everything first, so the same paste replaces it:
 * the editor treats it as an ordinary paste over a selection, so
 * Ctrl+Z in the box brings the old text back.
 */
export type InsertMode = "append" | "replace";

export async function insertIntoEditor(
  editor: HTMLElement,
  text: string,
  mode: InsertMode = "append",
): Promise<boolean> {
  if (!text.trim()) return false;
  const before = normalize(editor.textContent ?? "");
  const replacing = mode === "replace";
  const place = replacing ? selectAll : placeCaretAtEnd;
  // Appending to a draft: start on a new paragraph. Whitespace is
  // ignored by `landed`, so verification is unchanged.
  const payload = !replacing && before !== "" ? `\n\n${text}` : text;

  place(editor);
  if (replacing) await selectionSettled(editor.ownerDocument);

  const paste = makePasteEvent(payload);
  editor.dispatchEvent(paste);
  if (await landed(editor, before, text, replacing)) return true;
  if (paste.defaultPrevented) return false;

  place(editor);
  if (replacing) await selectionSettled(editor.ownerDocument);
  editor.ownerDocument.execCommand("insertText", false, payload);
  return landed(editor, before, text, replacing);
}
