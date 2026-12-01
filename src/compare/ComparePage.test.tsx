/** @vitest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteId } from "../models/site";
import { ComparePage, type ComparePageProps } from "./ComparePage";
import { addRound, newSession, type Answer, type CompareSession } from "./compareSession";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function props(overrides: Partial<ComparePageProps> = {}): ComparePageProps {
  return {
    session: newSession("s1", null, 0),
    projectName: "Trip",
    pack: { text: "PACK", summary: "Instructions · ≈10 tokens" },
    initialPrompt: "",
    sendExplained: true,
    hasChat: () => true,
    onExplained: vi.fn(),
    onAsk: vi.fn(),
    onRetry: vi.fn(),
    onPick: vi.fn(),
    onOpenChat: vi.fn(),
    onCloseChats: vi.fn(),
    ...overrides,
  };
}

const render = (p: ComparePageProps) => act(() => root.render(<ComparePage {...p} />));
const button = (text: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(text)) as HTMLButtonElement;
const click = (el: HTMLElement) => act(() => el.click());

function type(text: string) {
  const area = container.querySelector("textarea")!;
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    setter.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function withAnswers(answers: Partial<Record<SiteId, Partial<Answer>>>): CompareSession {
  const sites = Object.keys(answers) as SiteId[];
  let session = addRound(newSession("s1", null, 0), "Plan a trip", sites);
  for (const site of sites) {
    const answer = { status: "done", markdown: "", chatUrl: "", updates: 1, hiddenUpdates: 0, ...answers[site] } as Answer;
    session = { ...session, rounds: [{ ...session.rounds[0], answers: { ...session.rounds[0].answers, [site]: answer } }] };
  }
  return session;
}

describe("Compare: asking", () => {
  it("asks the chosen sites, with the project's context when ticked", () => {
    const p = props({ initialPrompt: "Plan a trip" });
    render(p);
    expect(button("Ask all three").disabled).toBe(false);
    click(container.querySelectorAll<HTMLInputElement>(".aiw-cmp-site input")[1]); // untick Claude
    click(button("Ask ChatGPT and Gemini"));
    expect(p.onAsk).toHaveBeenCalledWith("Plan a trip", ["chatgpt", "gemini"], true);
  });

  it("explains once that it presses Send, and asks only after OK (D16)", () => {
    const p = props({ sendExplained: false });
    render(p);
    type("Plan a trip");
    click(button("Ask all three"));
    expect(p.onAsk).not.toHaveBeenCalled();
    expect(container.textContent).toContain("This sends your prompt for you");
    click(button("OK, ask"));
    expect(p.onExplained).toHaveBeenCalledOnce();
    expect(p.onAsk).toHaveBeenCalledWith("Plan a trip", ["chatgpt", "claude", "gemini"], true);
  });

  it("can't ask without a prompt or a site", () => {
    render(props());
    expect(button("Ask all three").disabled).toBe(true);
  });
});

describe("Compare: answers", () => {
  it("shows each answer, its status, and problems in plain words", () => {
    render(
      props({
        session: withAnswers({
          chatgpt: { markdown: "Four **days**." },
          claude: { status: "writing", markdown: "Thinking about" },
          gemini: { status: "problem", problem: "no-send-button" },
        }),
      }),
    );
    const cols = container.querySelectorAll(".aiw-cmp-col");
    expect(cols[0].querySelector("strong")?.textContent).toBe("days");
    expect(cols[1].textContent).toContain("Writing");
    expect(cols[2].textContent).toContain("Couldn't press Send");
    expect(button("Retry")).toBeDefined();
  });

  it("shows answer HTML as text, never as markup", () => {
    render(props({ session: withAnswers({ chatgpt: { markdown: '<img src=x onerror="alert(1)"> hi' } }) }));
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img");
  });

  it("maps where two finished answers differ, with highlights", () => {
    render(
      props({
        session: withAnswers({
          chatgpt: { markdown: "The train takes 3 hours." },
          claude: { markdown: "By train it's about 4 hours." },
        }),
      }),
    );
    expect(container.querySelector(".aiw-map")?.textContent).toContain("1 differ");
    expect(container.querySelectorAll(".aiw-map-mark--differ")).toHaveLength(2);
    click(button("All differences"));
    expect(container.textContent).toContain("Where the answers differ");
    click(button("Back to the answers"));
    expect(container.querySelector(".aiw-cmp-cols")).not.toBeNull();
  });

  it("picks a finished answer once", () => {
    const p = props({ session: withAnswers({ chatgpt: { markdown: "A" }, claude: { status: "writing" } }) });
    render(p);
    const picks = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).filter((b) => b.textContent === "Pick this answer");
    expect(picks[1].disabled).toBe(true);
    click(picks[0]);
    expect(p.onPick).toHaveBeenCalledWith("chatgpt");
  });
});
