// src/compare/ComparePage.tsx
// ------------------------------------------------------------
// THE COMPARE TAB'S VIEW (v0.14)
// ------------------------------------------------------------
//
// Responsibility:
// - the composer ("Ask all three"), the answer columns with their
//   status, the one-time Send explanation (D16), pick, retry,
//   continue
//
// IMPORTANT:
// - renders props only; every action is a callback (main.tsx wires
//   them to the controller and chrome.*)
// - answers are shown through MarkdownView (no innerHTML)
// ------------------------------------------------------------

import { useMemo, useState, type KeyboardEvent } from "react";
import { SITE_IDS, SITE_LABELS, type SiteId } from "../models/site";
import { MarkdownView, type Mark } from "./MarkdownView";
import { buildMap, highlightsFor } from "./disagreement/buildMap";
import { DifferencesView, MapStrip } from "./DisagreementViews";
import { currentRound, isFinished, type Answer, type CompareSession } from "./compareSession";

export type PackInfo = { text: string; summary: string };

export type ComparePageProps = {
  session: CompareSession;
  projectName: string | null;
  pack: PackInfo | null;
  initialPrompt: string;
  /** Has the user seen the one-time "this presses Send" explanation? (D16) */
  sendExplained: boolean;
  hasChat: (site: SiteId) => boolean;
  onExplained: () => void;
  onAsk: (prompt: string, sites: SiteId[], includePack: boolean) => void;
  onRetry: (site: SiteId) => void;
  onPick: (site: SiteId) => void;
  onOpenChat: (site: SiteId) => void;
  onCloseChats: () => void;
  /** D24: continue with one AI only: its chat, prompt in the box, unsent. */
  onContinueOnly: (site: SiteId, prompt: string) => void;
  /** A one-line message (saved, continued…), or null. */
  notice: string | null;
  /** How often each site was picked in this project. */
  pickCounts: Partial<Record<SiteId, number>>;
};

export function problemText(site: SiteId, problem: Answer["problem"]): string {
  const name = SITE_LABELS[site];
  switch (problem) {
    case "not-logged-in":
      return `Log in to ${name} in its tab, then Retry.`;
    case "site-check":
      return `${name} is checking your browser. Open its tab.`;
    case "no-composer":
      return `Couldn't find ${name}'s prompt box. Open its tab.`;
    case "insert-failed":
      return `Couldn't put your prompt in ${name}'s box. Open its tab.`;
    case "no-send-button":
      return `Couldn't press Send. Your prompt is in ${name}'s box: open the tab to send it.`;
    case "not-sent":
      return `Not sure it was sent. Open ${name}'s tab to check.`;
    case "no-reply":
      return `No answer from ${name}. It may have hit a message limit: open its tab.`;
    case "stalled":
      return `${name}'s answer stopped. Open its tab.`;
    case "tab-closed":
      return `${name}'s tab was closed. Retry opens a new chat.`;
    default:
      return `Something went wrong with ${name}. Open its tab.`;
  }
}

const STATUS_LABEL: Record<Answer["status"], string> = {
  opening: "Opening",
  sending: "Sending",
  writing: "Writing",
  done: "Done",
  problem: "Problem",
};

function SiteToggles(props: { sites: SiteId[]; onChange: (sites: SiteId[]) => void }) {
  return (
    <fieldset className="aiw-cmp-sites">
      <legend className="aiw-cmp-label">Send to</legend>
      {SITE_IDS.map((site) => {
        const on = props.sites.includes(site);
        return (
          <label key={site} className={`aiw-cmp-site${on ? " is-on" : ""}`}>
            <input
              type="checkbox"
              checked={on}
              onChange={() =>
                props.onChange(on ? props.sites.filter((s) => s !== site) : SITE_IDS.filter((s) => s === site || props.sites.includes(s)))
              }
            />
            <span className={`aiw-cmp-dot aiw-cmp-dot--${site}`} aria-hidden="true" />
            {SITE_LABELS[site]}
          </label>
        );
      })}
    </fieldset>
  );
}

function askLabel(sites: SiteId[]): string {
  if (sites.length === 3) return "Ask all three";
  if (sites.length === 2) return `Ask ${SITE_LABELS[sites[0]]} and ${SITE_LABELS[sites[1]]}`;
  if (sites.length === 1) return `Ask ${SITE_LABELS[sites[0]]}`;
  return "Choose a site";
}

/** The first-time explanation (D16), shown in place of the Ask button. */
function SendExplanation(props: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="aiw-cmp-explain" role="alertdialog" aria-labelledby="aiw-cmp-explain-title">
      <p id="aiw-cmp-explain-title" className="aiw-cmp-explain__title">
        This sends your prompt for you
      </p>
      <p className="aiw-cmp-explain__text">
        Compare opens a new chat on each site you chose, in your own accounts, puts your prompt in and presses Send,
        then brings the answers back here. Nothing else in AI Workspace ever sends anything.
      </p>
      <div className="aiw-cmp-explain__actions">
        <button type="button" className="aiw-button" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="button" className="aiw-button aiw-button--primary" onClick={props.onConfirm}>
          OK, ask
        </button>
      </div>
    </div>
  );
}

function Composer(props: ComparePageProps) {
  const [prompt, setPrompt] = useState(props.initialPrompt);
  const [sites, setSites] = useState<SiteId[]>([...SITE_IDS]);
  const [includePack, setIncludePack] = useState(props.pack !== null);
  const [explaining, setExplaining] = useState(false);
  const ready = prompt.trim().length > 0 && sites.length > 0;

  const ask = () => {
    if (!ready) return;
    if (!props.sendExplained) {
      setExplaining(true);
      return;
    }
    props.onAsk(prompt.trim(), sites, includePack && props.pack !== null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      ask();
    }
  };

  return (
    <section className="aiw-cmp-composer" aria-label="Ask all three">
      <label className="aiw-cmp-label" htmlFor="aiw-cmp-prompt">
        Your prompt
      </label>
      <textarea
        id="aiw-cmp-prompt"
        className="aiw-cmp-textarea"
        value={prompt}
        autoFocus
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Ask something you'd like three opinions on"
      />
      <SiteToggles sites={sites} onChange={setSites} />
      <label className={`aiw-cmp-pack${props.pack ? "" : " is-disabled"}`}>
        <input
          type="checkbox"
          checked={includePack && props.pack !== null}
          disabled={props.pack === null}
          onChange={(e) => setIncludePack(e.target.checked)}
        />
        <span>
          <span>Include the project's context</span>
          <span className="aiw-cmp-muted">
            {props.pack
              ? `${props.pack.summary}, added above your prompt`
              : props.projectName
                ? `"${props.projectName}" has no instructions or pinned items`
                : "No current project"}
          </span>
        </span>
      </label>
      <footer className="aiw-cmp-composer__footer">
        {explaining ? (
          <SendExplanation
            onCancel={() => setExplaining(false)}
            onConfirm={() => {
              setExplaining(false);
              props.onExplained();
              props.onAsk(prompt.trim(), sites, includePack && props.pack !== null);
            }}
          />
        ) : (
          <>
            <span className="aiw-cmp-muted aiw-cmp-grow">
              Opens a new chat on each site and presses Send for you. The answers come back here.
            </span>
            <button type="button" className="aiw-button aiw-button--primary" disabled={!ready} onClick={ask}>
              {askLabel(sites)}
              <kbd className="aiw-cmp-kbd">Ctrl+Enter</kbd>
            </button>
          </>
        )}
      </footer>
    </section>
  );
}

function AnswerColumn(props: {
  site: SiteId;
  answer: Answer;
  marks: Mark[];
  picked: boolean;
  canPick: boolean;
  hasChat: boolean;
  onPick: () => void;
  onRetry: () => void;
  onOpenChat: () => void;
}) {
  const { site, answer } = props;
  return (
    <article className={`aiw-cmp-col${props.picked ? " is-picked" : ""}`} aria-label={SITE_LABELS[site]}>
      <header className="aiw-cmp-col__head">
        <span className={`aiw-cmp-dot aiw-cmp-dot--${site}`} aria-hidden="true" />
        <span className="aiw-cmp-col__name">{SITE_LABELS[site]}</span>
        <span className={`aiw-cmp-status aiw-cmp-status--${answer.status}`}>{STATUS_LABEL[answer.status]}</span>
        <span className="aiw-cmp-grow" />
        {props.hasChat && (
          <button type="button" className="aiw-button aiw-button--sm" onClick={props.onOpenChat}>
            Open chat
          </button>
        )}
      </header>
      <div className="aiw-cmp-col__body">
        {answer.status === "problem" && (
          <p className="aiw-cmp-problem" role="status">
            {problemText(site, answer.problem)}
          </p>
        )}
        {answer.status === "done" && answer.unsettled && (
          <p className="aiw-cmp-unsettled" role="status">
            {SITE_LABELS[site]} may still be finishing this answer in its background tab. Open its chat for a moment
            to finish it; the text here updates.
          </p>
        )}
        {answer.markdown ? (
          <MarkdownView markdown={answer.markdown} marks={props.marks} />
        ) : answer.status !== "problem" ? (
          <p className="aiw-cmp-muted">{answer.status === "opening" ? "Opening a new chat…" : "Waiting for the answer…"}</p>
        ) : null}
      </div>
      <footer className="aiw-cmp-col__foot">
        {answer.status === "problem" && (
          <button type="button" className="aiw-button" onClick={props.onRetry}>
            Retry
          </button>
        )}
        <span className="aiw-cmp-grow" />
        {props.picked ? (
          <span className="aiw-cmp-picked">Picked</span>
        ) : answer.status === "done" && answer.unsettled && props.hasChat ? (
          <button type="button" className="aiw-button aiw-button--primary" onClick={props.onOpenChat}>
            Open chat to finish
          </button>
        ) : (
          <button
            type="button"
            className="aiw-button aiw-button--primary"
            disabled={!props.canPick || answer.status !== "done"}
            onClick={props.onPick}
          >
            Pick this answer
          </button>
        )}
      </footer>
    </article>
  );
}

function ContinueBar(props: ComparePageProps & { sites: SiteId[] }) {
  const [prompt, setPrompt] = useState("");
  const round = currentRound(props.session)!;
  const allDone = round.sites.every((s) => isFinished(round.answers[s]));
  const pick = round.pick;
  const ask = () => {
    if (!prompt.trim() || !allDone) return;
    props.onAsk(prompt.trim(), props.sites, false);
    setPrompt("");
  };
  return (
    <section className="aiw-cmp-continue" aria-label="Continue">
      <textarea
        className="aiw-cmp-textarea aiw-cmp-textarea--short"
        value={prompt}
        placeholder={allDone ? "Next prompt" : "Waiting for the answers…"}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            ask();
          }
        }}
      />
      <div className="aiw-cmp-continue__actions">
        <span className="aiw-cmp-muted aiw-cmp-grow">
          {pick
            ? `Asking again: the others get the ${SITE_LABELS[pick]} answer you picked as context.`
            : "Each AI continues its own chat. Pick an answer to share it with the others."}
        </span>
        {pick && props.hasChat(pick) && (
          <button
            type="button"
            className="aiw-button"
            disabled={!prompt.trim()}
            onClick={() => {
              props.onContinueOnly(pick, prompt.trim());
              setPrompt("");
            }}
          >
            Only {SITE_LABELS[pick]}
          </button>
        )}
        <button type="button" className="aiw-button aiw-button--primary" disabled={!prompt.trim() || !allDone} onClick={ask}>
          {props.sites.length === 3 ? "Ask all three again" : askLabel(props.sites).replace(/^Ask/, "Ask again:")}
        </button>
      </div>
    </section>
  );
}

function PickCounts({ counts }: { counts: Partial<Record<SiteId, number>> }) {
  const entries = (Object.keys(counts) as SiteId[]).filter((s) => counts[s]).sort((a, b) => counts[b]! - counts[a]!);
  if (!entries.length) return null;
  return (
    <span className="aiw-cmp-muted" title="How often you picked each AI in this project">
      Your picks here: {entries.map((s) => `${SITE_LABELS[s]} ${counts[s]}`).join(" · ")}
    </span>
  );
}

export function ComparePage(props: ComparePageProps) {
  const [viewed, setViewed] = useState<number | null>(null);
  const latest = props.session.rounds.length - 1;
  // Looking back at an earlier round is read-only; new rounds show themselves.
  const viewIndex = viewed !== null && viewed < latest ? viewed : latest;
  const round = props.session.rounds[viewIndex] ?? null;
  const isLatest = viewIndex === latest;
  const [showAll, setShowAll] = useState(false);
  // The map, once at least two answers are done (design §5).
  const doneAnswers = round
    ? Object.fromEntries(
        round.sites.filter((s) => round.answers[s]?.status === "done").map((s) => [s, round.answers[s]!.markdown]),
      )
    : {};
  const doneKey = JSON.stringify(doneAnswers);
  const map = useMemo(
    () => (Object.keys(doneAnswers).length >= 2 ? buildMap(doneAnswers) : null),
    [doneKey],
  );
  if (round && map && showAll) {
    return <DifferencesView map={map} sites={round.sites} onClose={() => setShowAll(false)} />;
  }
  return (
    <div className="aiw-cmp">
      <header className="aiw-cmp-head">
        <h1 className="aiw-cmp-title">Compare</h1>
        {props.projectName && <span className="aiw-cmp-muted">{props.projectName}</span>}
        {round && props.session.rounds.length > 1 && (
          <nav className="aiw-cmp-rounds" aria-label="Rounds">
            {props.session.rounds.map((r, i) => (
              <button
                key={i}
                type="button"
                className={`aiw-cmp-round${i === viewIndex ? " is-current" : ""}`}
                aria-current={i === viewIndex ? "true" : undefined}
                title={r.prompt}
                onClick={() => setViewed(i === latest ? null : i)}
              >
                Round {i + 1}
                {r.pick ? ` · ${SITE_LABELS[r.pick]}` : ""}
              </button>
            ))}
          </nav>
        )}
        {round && <span className="aiw-cmp-muted aiw-cmp-prompt">{round.prompt}</span>}
        <span className="aiw-cmp-grow" />
        {props.notice && (
          <span className="aiw-cmp-notice" role="status">
            {props.notice}
          </span>
        )}
        <PickCounts counts={props.pickCounts} />
        {round && (
          <button type="button" className="aiw-button" onClick={props.onCloseChats}>
            Close the chats
          </button>
        )}
      </header>
      {!round ? (
        <Composer {...props} />
      ) : (
        <>
          {map && <MapStrip map={map} sites={round.sites} onShowAll={() => setShowAll(true)} />}
          <div className="aiw-cmp-cols" style={{ gridTemplateColumns: `repeat(${round.sites.length}, minmax(0, 1fr))` }}>
            {round.sites.map((site) => (
              <AnswerColumn
                key={site}
                site={site}
                answer={round.answers[site]!}
                marks={map ? highlightsFor(map, site) : []}
                picked={round.pick === site}
                canPick={round.pick === undefined && isLatest}
                hasChat={isLatest && props.hasChat(site)}
                onPick={() => props.onPick(site)}
                onRetry={() => props.onRetry(site)}
                onOpenChat={() => props.onOpenChat(site)}
              />
            ))}
          </div>
          {isLatest && <ContinueBar {...props} sites={round.sites} />}
        </>
      )}
    </div>
  );
}
