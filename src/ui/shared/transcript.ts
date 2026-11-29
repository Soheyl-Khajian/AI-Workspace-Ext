// src/ui/shared/transcript.ts
// ------------------------------------------------------------
// SAVED-CONVERSATION TRANSCRIPT FORMAT (ONE DEFINITION)
// ------------------------------------------------------------
//
// The format a saved conversation is stored in, written by the chat
// feature (Save this chat) and read back by the items feature (Split,
// Trim; v0.12). Shared here so the two can never drift apart:
//
//   # <title>
//
//   Saved from Claude · <url>
//
//   **You:**
//
//   <message>
//
//   **Claude:**
//
//   <message>
//
// IMPORTANT:
// - PURE: no DOM, no storage
// - parseTranscript understands only transcripts in this format (the
//   speaker lines are what it splits on). A hand-edited transcript
//   whose speaker lines are gone parses as null, and the Split / Trim
//   actions simply don't show
// - formatTranscript(parseTranscript(x)) === x for any transcript the
//   extension wrote (tested)
// ------------------------------------------------------------

import { SITE_LABELS } from "../../models/site";

export type TranscriptMessage = {
  role: "user" | "assistant";
  /** "You", or the assistant's name ("ChatGPT", "Claude", "Gemini"). */
  speaker: string;
  body: string;
};

export type Transcript = {
  /** Everything before the first speaker line (title and source). */
  header: string;
  messages: TranscriptMessage[];
};

const USER_SPEAKER = "You";
const ASSISTANT_SPEAKERS = Object.values(SITE_LABELS);
const SPEAKER_LINE = new RegExp(
  `^\\*\\*(${[USER_SPEAKER, ...ASSISTANT_SPEAKERS].join("|")}):\\*\\*$`,
);

export function formatTranscript(transcript: Transcript): string {
  const parts = [transcript.header];
  for (const message of transcript.messages) {
    parts.push(`**${message.speaker}:**`, message.body);
  }
  return parts.join("\n\n");
}

export function parseTranscript(text: string): Transcript | null {
  const lines = text.split("\n");
  const starts: number[] = [];
  lines.forEach((line, index) => {
    if (SPEAKER_LINE.test(line)) starts.push(index);
  });
  if (starts.length === 0) return null;

  const header = lines.slice(0, starts[0]).join("\n").replace(/\n+$/, "");
  const messages = starts.map((start, i) => {
    const speaker = lines[start].slice(2, -3);
    const end = i + 1 < starts.length ? starts[i + 1] : lines.length;
    const body = lines
      .slice(start + 1, end)
      .join("\n")
      .replace(/^\n+/, "")
      .replace(/\n+$/, "");
    return {
      role: speaker === USER_SPEAKER ? ("user" as const) : ("assistant" as const),
      speaker,
      body,
    };
  });
  return { header, messages };
}

export { USER_SPEAKER };
