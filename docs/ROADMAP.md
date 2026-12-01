# AI Workspace — Roadmap to v1.0.0

Status: **proposed, awaiting the owner's OK** · Last updated: 2026-11-30 · `main`: `v0.8.0` · `dev`: `v0.13.0`

This is the shared reference for where the project is going. When a decision changes, update this file in the same PR as the change.

The plan has three stages, in this order:

1. **Stage A: review and release what is already on `dev`.** Five phases (v0.9 to v0.13) sit on `dev` and none of them has reached `main`. The owner reviews them one at a time and merges each reviewed one into `main`. **Stage A runs alongside Stage B** (agreed 2026-12-01): each review brief is written as soon as its phase lands on `dev`, and Stage A must be finished before any outside user gets a build.
2. **Stage B: the road to v1.0.** A live test bench on all three sites, then Compare and the features built on it, then trust work, then the store release.
3. **Stage C: after v1.0.** Ideas we agreed are good but that should wait for real users.

---

## The v1.0 product

> **One workspace for all your AIs.**
> Ask ChatGPT, Claude and Gemini at once, see exactly where they disagree, keep the best answer, and carry your project's context to whichever one you use next.

Two halves, and each makes the other stronger:
- **Memory** (built, v0.9–v0.13): projects and items shared by every site, one-click saves, a context pack inserted into any chat.
- **Many models** (Stage B): use the three sites *together* instead of one at a time. No vendor can build this, because each one sells only its own model.

The extension stays **local-only**: no backend, no accounts, no API keys. "Many models" works through the chat sites you are already logged into, using the same adapters that save and insert today.

---

## Where we are

| Branch | Version | What it contains |
|---|---|---|
| `main` | v0.8.0 | Projects and items, right-click capture, clipboard context pack, search, JSON export/import, the backup ring. **chatgpt.com only.** |
| `dev` | v0.13.0 | Everything above, plus five phases: one workspace on all three sites, site adapters with Save buttons, context pack v2, daily-use polish, UI rework. 218 files changed, 71 commits, 547 tests. |

`main` is an ancestor of `dev` (no divergence), so each phase's merge commit on `dev` is a clean point the owner can merge into `main` on its own.

---

## Stage A: review and release `dev`

**Goal:** the owner knows exactly what changed compared with `main` and how the extension works, and `main` catches up phase by phase.

### How a review round works

1. **Claude prepares a review brief** for the phase. It covers:
   - what changed compared with the step before, and why;
   - how it works, with a diagram of the data flow;
   - the files to read, in reading order, and which ones are tests;
   - known risks and limits;
   - a test script for **all three sites**.
2. **The owner reads the code and tests it**, using `git diff <before>..<phase merge>` or the original PR on GitHub.
3. **Problems found become `fix/...` PRs into `dev`**, as usual.
4. **The owner merges that phase into `main`** once satisfied: `git merge <phase merge commit>` on `main`, then optionally tags it so `release.yml` builds a zip. Claude never does this step.

Briefs live in `docs/review/` (one file per round), so they stay next to the code and can be corrected in the same PR as a fix.

### The rounds, in order

Each round builds on the one before, so they must be reviewed in this order.

| Round | Phase | Merge commit on `dev` | Size | What to focus on |
|---|---|---|---|---|
| R1 | **v0.9 Foundation** | `16d4fd7` (PR #12) | 44 files, +2539 / −437 | **Highest risk: your data.** The storage move to the extension origin, the message layer, the one-time migration from the old chatgpt.com database, and the Shadow DOM. Test: upgrade a v0.8 install with real-looking data and confirm nothing is lost and the old database is untouched. |
| R2 | **v0.10 Site adapters** (0.10.0–0.10.2) | `903cb33` (PRs #13–#16) | 67 files, +3819 / −150 (plus PR #13, which only normalised line endings in 94 files: review it with whitespace ignored) | How each site's page is read (`selectors.ts`), Markdown conversion, the hover Save button, and the performance rules (D9). Test: save text, code, tables and whole chats on all three sites. |
| R3 | **v0.11 Context pack v2** | `37fc5e0` (PR #17) | 42 files, +1898 / −175 | Pack building, the token estimate, insert into the prompt box, "New chat in …". Test: insert on all three sites, with and without text already in the box. |
| R4 | **v0.12 Daily-use polish** (0.12.0, 0.12.1) | `9b16061` (PRs #19, #20) | 51 files, +2120 / −93 | Shortcuts, Trim and Split, search filters, the welcome screen. |
| R5 | **v0.13 UI rework** (+ hint fix) | `12c7ff2` (PRs #21, #22) | 103 files, +5358 / −1179 | The window, the orb menu, selection and bulk actions, the current project, themes, settings, Replace. |

**Done when:** all five rounds are reviewed, fixes are merged into `dev`, and `main` is at v0.13 (or later, with the review fixes).

---

## Stage B: the road to v1.0

### Ground rules for Stage B

- **Test on all three sites, every phase.** No phase is "done" because it works on Gemini. Each phase's "Done when" lists checks for ChatGPT, Claude and Gemini, and the live test bench (B0) is how Claude runs them.
- **Spikes are short.** A spike answers one question on live sites, takes only as long as that needs (one hour at most), and the answer goes into the phase's design.
- **Design first.** Each phase starts with a short technical design (what changes, data flow, risks and rollback, how the owner tests it) and the owner's OK, as before.
- **One phase = one PR into `dev`.** Releases into `main` stay the owner's call.
- **Early users once Compare works.** Compare is the feature that makes people install it. A small unlisted beta (5–10 people) after it gives feedback long before v1.0, once Stage A has caught up.

### The order, and why

| Phase | What | Size | Why this position |
|---|---|---|---|
| **B0** | Live test bench on all three sites | S | Compare sends prompts and reads replies on three live sites. That can't be built fast if only Gemini can be checked live. |
| **v0.14** | **Compare** + disagreement map + limit detection | L | The owner's favourite and the product's reason to exist. Everything after reuses its plumbing. |
| **v0.15** | **The Council** (settle it, merge answers) | M | Turns "they disagree" into "here is the resolved answer". It is the natural next click inside Compare. |
| **v0.16** | **Hand-offs** (continue elsewhere, second opinion) | M | Small additions on the same plumbing that help in every chat, not only in Compare. |
| **v0.17** | **Relays** (chains of models, saved as recipes) | M | Needs the send/read plumbing to be proven by v0.14–v0.16 first. |
| **v0.18** | **Zero-click context** (project hub, `@project` in the prompt box) | M | The memory half catches up with the many-models half. |
| **v0.19** | **Your leaderboard → smart routing** | S–M | Needs weeks of real Compare picks before it can say anything true. |
| **v0.20** | **Trust** (trash, export, health, diagnostics, scale) | M | Things outside users need before a public listing. |
| **v1.0.0** | **Ship** (Chrome Web Store) | S | |

Sizes: S ≈ a day or two of work, M ≈ several days, L ≈ a week or more, counting owner testing.

---

### B0 — Live test bench on all three sites

**Problem:** headless Chrome sees a Cloudflare check on ChatGPT and Claude, so Claude can live-test only logged-out Gemini (one prompt per session). Every other check falls on the owner.

**Plan:**
- A **dedicated test profile on the owner's machine**, outside the repo, logged into all three sites by the owner once. Claude drives it as a normal (headed) Chrome window over CDP: load the unpacked build, open each site, run a scripted check, report on screen.
- **Fallback, if Cloudflare still blocks a CDP-driven window:** Claude in Chrome, driving the owner's own Chrome, with the owner's permission per session.
- **Last resort:** a written checklist the owner runs by hand, the same for every phase.
- **One scripted smoke test** (`scripts/live-check`), the same on every site: find messages, save one, insert into the box, replace, read the title. Later phases add send and read-reply.

**Privacy (D7 still holds):** nothing seen in the profile is written into the repo. Results are printed, never saved as fixtures. The script contains no account details.

**Spike (1 hour):** can a CDP-driven, headed Chrome with a logged-in profile open ChatGPT and Claude without a Cloudflare block?

**Done when:** Claude can run the smoke test on ChatGPT, Claude and Gemini and show the result.

---

### v0.14 — Compare

**What the user does:**
1. Type one prompt in **Ask all three** (the window's "Ask all" view, or the orb menu). Choose the sites and whether to include the project's context pack.
2. The answers appear **side by side as they stream**.
3. A **disagreement map** across the top shows what all three agree on, where they differ (numbers, prices, names, yes/no), and what only one of them said. The matching passages are highlighted in each answer.
4. **Pick the best answer.** It is saved to the project, and the pick is recorded.
5. **Continue:** send the follow-up to all three again (each builds on your pick), or continue with the winner only.

**How it works:**
- The service worker opens a new chat on each chosen site as a **background tab** (your current chat is untouched) and coordinates the session.
- Each tab's content script inserts the prompt through the existing insert path, then presses **Send** (a new per-site hook in `selectors.ts`).
- The adapter that powers Save watches the reply (streaming → finished) and converts it to Markdown. Progress goes back through the service worker to the tab showing Compare.
- The disagreement map is computed **locally, with no AI call**: line up sections, extract numbers, amounts, names and yes/no claims, compare them. It's a heuristic, strong on facts and figures. The Council (v0.15) handles subtle disagreement.
- **Limit detection:** a new adapter hook recognises a site's "message limit reached" state. The column says so and offers to continue on another site. This is the first part of "never stuck at a limit".
- **Storage:** a new IndexedDB store for compare sessions (prompt, answers, pick, time). An additive schema change; existing data is untouched.

**Decision D16 (agreed):** Ask-all **presses Send for you**, only when you press "Ask all three", with a one-time explanation. Everywhere else, nothing is ever sent.

**Spike (1 hour, on all three sites):** in a background tab, insert, press Send, and read the reply back until it finishes. Does streaming slow down or stop while the tab is hidden?

**Risks:** background tabs may be throttled (the spike answers this; the fallback is a visible tab group). A logged-out or blocked site shows a clear message in its column, and the other two still work. Site redesigns now affect sending too, still fixed in that site's `selectors.ts` only.

**Rollback:** isolated in `features/compare/`, plus optional adapter hooks. Reverting the PR removes it; the new store is left unused.

**Done when:** on ChatGPT, Claude and Gemini, a prompt is sent to all three, the answers stream into Compare, the map's differences are correct on a set of sample prompts, a pick is saved to the project, and continuing works in both modes. With one site logged out, the other two still work.

---

### v0.15 — The Council

- **"Ask them to settle it":** sends the list of differences back to all three, each with the others' answers, and asks them to resolve each point. Rounds are shown in Compare.
- **Merge:** one chosen model writes a final answer from all three, followed by the disagreements that remain.
- **Done when:** on all three sites, a council round runs and its result is shown and saved, and Merge produces one answer that names the remaining disagreements.

### v0.16 — Hand-offs

- **Continue on another model:** from any chat, the current AI writes a hand-off brief (goal, decisions so far, open questions), and a new chat on another site opens with it in the box. This completes "never stuck at a limit": when the limit banner appears, the button is right there.
- **Second opinion:** on any reply, one click asks another site to critique it. The answer appears beside the reply.
- **Done when:** a hand-off works in every direction between the three sites (six pairs), and a second opinion works on every site.

### v0.17 — Relays

- **A chain of steps across models**, for example Gemini researches, then Claude drafts, then ChatGPT reviews. Each step gets the previous step's output.
- **Saved as recipes** in the project, run again with a new input in one click. A few built-in recipes ship as examples.
- **Done when:** a three-step relay that uses all three sites runs end to end, can be stopped mid-way, and is saved and rerun as a recipe.

### v0.18 — Zero-click context

- **The project hub:** a project lists its chats on every site (saved as you work in them), with one click to reopen each.
- **New chat, already filled:** a new chat for a project opens with its standing context in the box.
- **Quick insert in the prompt box:** typing `@project` or `//` in a site's prompt box offers items and packs to insert, without opening the window.
- **Done when:** all three work on all three sites, and `@` insert does not interfere with the sites' own `@` and `/` menus.

### v0.19 — Your leaderboard → smart routing

- **The leaderboard:** your Compare picks, by project and by kind of task ("Claude wins 7 of 10 of your writing prompts").
- **Smart routing:** for a single-model prompt, suggest the model you usually pick for that kind of task. It's only a suggestion, and it's computed locally from your own picks.
- **Done when:** the numbers are correct for a set of sample sessions, and the suggestion appears only once there are enough picks to back it.

### v0.20 — Trust

- **Trash:** deleted items and projects are recoverable for 30 days.
- **Markdown export** of a project, alongside the JSON backup.
- **Breakage warnings:** when a site's adapter stops finding things, say so clearly and point to the fallback.
- **Diagnostics:** a local error log the user can export when reporting a bug. Nothing is sent.
- **Scale:** stays fast with thousands of items and hundreds of compare sessions (measured, with a budget like D9).
- **Permissions review:** request only the hosts and APIs we actually use.
- **Done when:** each of the above is tested on all three sites, and the scale budget is met.

### v1.0.0 — Ship

- A Chrome Web Store listing: screenshots (the owner's call), a description, and a privacy policy ("nothing leaves your browser except what you send to the chat sites yourself").
- A license decision (the owner's call).
- **Goal after shipping:** the beta users plus 10–20 new ones, whose feedback decides v1.1.

---

## Stage C: after v1.0

Agreed as good ideas, parked until there are real users:
- **Memory that recalls itself:** an opt-in archive of your chats, importing ChatGPT and Claude data exports, local semantic search with a bundled on-device model (no network), suggestions while you type, and marking facts and decisions so the project brief writes itself.
- **More assistants:** Copilot, Perplexity, DeepSeek, Grok, with an adapter kit that makes a new site a one-file job.
- **Calling model APIs** with the user's own key.
- **Cloud sync and accounts**, Firefox and Safari.

---

## Decisions

### Agreed

| # | Decision | Notes |
|---|---|---|
| D1 | **The orb stays as the UI**, not Chrome's native side panel | The orb runs on every supported site. Cross-site support comes from moving storage, not from changing the UI surface. |
| D2 | **Storage moves to the extension origin** | The service worker owns IndexedDB; content scripts read and write through messages. |
| D3 | **The orb UI is rendered inside a Shadow DOM** | Needed to isolate it from three different host stylesheets. |
| D4 | **v1.0 sites: ChatGPT, Claude, Gemini** | Others come after v1.0 (Stage C). |
| D5 | **One phase = one PR into `dev`** | Each phase is one testable block. A release (`dev` → `main`, merged by the owner) may bundle one or more phase PRs. |
| D6 | **Local-only through v1.0** | No backend, no accounts, no API keys. Compare uses the chat sites the user is logged into, not APIs. |
| D7 | **No page captured on the owner's machine goes into the repo** | Adapter fixtures are hand-written models of each site's page. Live checks (the dev-only Alt+Shift+A report, the B0 test bench) show results on screen only. |
| D8 | **Hover save button, not buttons inside the page** | Drawn in our shadow root; the sites' own DOM is never modified. It sits beside the line under the pointer (text) or in the bottom-right corner (code, tables). |
| D9 | **Performance budget for our UI** | No live blur (`backdrop-filter`), small shadows only, fade-only entrances, no hover movement, reduced motion respected, production React in every build. Guarded by `styles.test.ts`. |
| D10 | **Context pack v2 shape** (v0.11) | Pinned items first, then ticked items in tick order, with ↑ ↓ for the session. A neutral opening line. Token warnings at ≈8k and ≈32k. "New chat in …" opens a new tab. |
| D11 | **Daily-use polish choices** (v0.12) | Shortcuts Alt+Shift+O / S / P (remappable). Split keeps the original conversation. The welcome shows once, only on an empty workspace. |
| D12 | **UI rework** (v0.13) | One movable, resizable window, remembered per site; it closes on a click outside or on the orb. A vertical orb menu. Light and dark themes. Geist font, line icons, no emoji. |
| D13 | **General selection** (v0.13) | A selection bar acts on the selected items: Move, Pin, Delete. Bulk edits are one transaction each; deleting 2+ items takes a safety backup first. |
| D14 | **A current project** (v0.13) | Remembered locally and shared by every tab. Saves go to it (else the Inbox), and Alt+Shift+L inserts its standing context. |
| D15 | **The pack is always visible** (v0.13) | A live pack bar at the bottom of the Items window with Insert into chat. Ticked = in the pack. |
| D17 | **Spikes are short** | Agreed 2026-11-30, refined 2026-12-01. Each spike answers one question, on all three sites, and takes only as long as that needs (one hour at most). |
| D18 | **Stage A runs alongside Stage B** | Agreed 2026-12-01. New phases keep landing on `dev`; each phase's review brief is written when it lands; Stage A finishes before any outside user gets a build. |
| D16 | **Ask all three presses Send for you** | Agreed 2026-12-01 (v0.14). Only when you click "Ask all three", with a one-time explanation. Every other feature still never sends. |
| D23 | **Compare lives in its own tab** | Agreed 2026-12-01 (v0.14). An extension page next to the current tab: room for three columns, and it stays alive while answers stream. Started from the orb menu, the Items window or Alt+Shift+C. |
| D24 | **Continuing with one AI inserts, never sends** | Agreed 2026-12-01 (v0.14). It switches to that AI's tab with the prompt in the box. |
| D25 | **Continuing with all three** | Agreed 2026-12-01 (v0.14). Each AI continues its own chat; the ones not picked get the picked answer as context first. |

### Proposed (need the owner's OK)

| # | Proposal | Claude's recommendation |
|---|---|---|
| D19 | **The live test bench** (B0) | A dedicated, logged-in test profile on the owner's machine, driven by Claude; Claude in Chrome as the fallback. |
| D20 | **Early beta once Compare works** | Yes: 5–10 people with an unlisted build, after Stage A has caught up, instead of waiting for v1.0. |
| D21 | **Sites beyond three** | After v1.0 (Stage C). |
| D22 | **A bundled local model** | After v1.0 (Stage C). |

---

## How work flows

- Stage A fixes are `fix/...` branches, one PR into `dev` each.
- Each Stage B phase is developed on `feat/v0.x-<name>` and lands in `dev` as **one PR**, with a version bump and a `CHANGELOG.md` entry.
- The owner tests `dev` and merges into `main`, a phase or several at a time. Claude never touches `main` (see `CLAUDE.md`).

## Progress

| Phase | Status | PR |
|---|---|---|
| v0.9 Foundation | on `dev`, owner-tested 2026-11-29 · review R1 pending · not in `main` | #12 |
| v0.10 Site adapters | on `dev` (0.10.0–0.10.2), owner-tested 2026-11-30 · review R2 pending · not in `main` | #14, #15, #16 |
| v0.11 Context pack v2 | on `dev`, owner-tested 2026-11-30 · review R3 pending · not in `main` | #17 |
| v0.12 Daily-use polish | on `dev` (0.12.0, 0.12.1) · review R4 pending · not in `main` | #19, #20 |
| v0.13 UI rework | on `dev`, owner-tested 2026-11-30 · review R5 pending · not in `main` | #21, #22 |
| B0 Live test bench | not started | — |
| v0.14 Compare | built 2026-12-01, live-tested by Claude on all three sites · owner test pending · review brief `docs/review/v0.14-compare.md` | #26 (design), #27 |
| v0.15 The Council | not started | — |
| v0.16 Hand-offs | not started | — |
| v0.17 Relays | not started | — |
| v0.18 Zero-click context | not started | — |
| v0.19 Leaderboard → routing | not started | — |
| v0.20 Trust | not started | — |
| v1.0.0 Ship | not started | — |
