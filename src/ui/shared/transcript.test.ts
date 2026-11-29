// src/ui/shared/transcript.test.ts

import { describe, expect, it } from "vitest";
import { formatTranscript, parseTranscript } from "./transcript";

const SAVED = [
  "# Sorting basics",
  "",
  "Saved from Claude · https://claude.ai/chat/abc",
  "",
  "**You:**",
  "",
  "Explain sorting.",
  "",
  "**Claude:**",
  "",
  "Sorting puts items in order.",
  "",
  "```python",
  "sorted([3, 1])",
  "```",
  "",
  "**You:**",
  "",
  "Which is fastest?",
].join("\n");

describe("parseTranscript", () => {
  it("splits a saved transcript into header and messages", () => {
    expect(parseTranscript(SAVED)).toEqual({
      header: "# Sorting basics\n\nSaved from Claude · https://claude.ai/chat/abc",
      messages: [
        { role: "user", speaker: "You", body: "Explain sorting." },
        {
          role: "assistant",
          speaker: "Claude",
          body: "Sorting puts items in order.\n\n```python\nsorted([3, 1])\n```",
        },
        { role: "user", speaker: "You", body: "Which is fastest?" },
      ],
    });
  });

  it("round-trips exactly", () => {
    expect(formatTranscript(parseTranscript(SAVED)!)).toBe(SAVED);
  });

  it("recognises every assistant name the extension writes", () => {
    for (const name of ["ChatGPT", "Claude", "Gemini"]) {
      expect(parseTranscript(`# T\n\n**${name}:**\n\nHi`)?.messages[0].role).toBe("assistant");
    }
  });

  it("is null for text without speaker lines (e.g. hand-edited)", () => {
    expect(parseTranscript("Just some notes\n\n**Bold:** not a speaker")).toBeNull();
    expect(parseTranscript("")).toBeNull();
  });
});
