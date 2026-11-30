# AI Workspace — Roadmap to v1.0.0

Status: **active** · Last updated: 2026-11-29 · Current version: `v0.12.1`

This is the shared reference for where the project is going. When a decision changes, update this file in the same PR as the change.

---

## The v1.0 product

> **One project memory that works across ChatGPT, Claude and Gemini.**
> One click saves any reply or code block on any of these sites. One more click loads the right project context into a chat on any of them.

Native "Projects" features (ChatGPT Projects, Claude Projects) tie your context to one vendor. This extension exists so that context **moves with you**, and every phase below either builds that or removes something in its way.

"Supporting different models" in v1.0 means **supporting the chat sites**. The extension stays local-only, with no API keys and no network calls. Calling models directly comes after v1.0.

## Where we are (v0.8.0)

What already works:
- Projects and typed items
- Saving a selected passage or a link through the right-click menu
- A Markdown context pack copied to the clipboard
- Search
- JSON export and import
- An automatic 5-snapshot backup ring
- A React UI with solid architecture and tests

What blocks v1.0:
1. **Data is tied to the chatgpt.com origin** (IndexedDB on the page's origin), so any other site would get an empty workspace.
2. **The UI is injected straight into the page with no style isolation**, so it would clash with each site's CSS.
3. **The extension never reads the conversation and never writes into the prompt box.** Nothing in it is specific to AI chats.
4. **The context pack is a straight join of every item onto the clipboard.** You can't choose items, there are no instructions or token count, and it can't insert into the chat.
5. **No users and no store listing**, so there's no feedback loop.

## Decisions (agreed)

| # | Decision | Notes |
|---|---|---|
| D1 | **The orb stays as the UI**, not Chrome's native side panel | The orb runs on every supported site. Cross-site support comes from moving storage, not from changing the UI surface. |
| D2 | **Storage moves to the extension origin** | The service worker owns IndexedDB; content scripts read and write through messages. |
| D3 | **The orb UI is rendered inside a Shadow DOM** | Needed to isolate it from three different host stylesheets. |
| D4 | **v1.0 sites: ChatGPT, Claude, Gemini** | Others (Perplexity and so on) come after v1.0 if there's demand. |
| D5 | **One phase = one PR into `dev`** | Each phase is one testable block. A release (`dev` → `main`, merged by the owner) may bundle one or more phase PRs. |
| D6 | **Local-only through v1.0** | No backend, no accounts, no API keys. |
| D7 | **No page captured on the owner's machine goes into the repo** | Adapter fixtures are hand-written models of each site's page. Live behaviour is checked by the owner with the dev-only Alt+Shift+A adapter check, which shows results on screen only. |
| D12 | **UI rework** (agreed for v0.13, from the owner's report and an approved mockup) | One movable, resizable window instead of a fixed centred panel, remembered per site; it closes on a click outside or on the orb. A vertical orb menu replaces the radial fan. Two themes following the system setting. Geist bundled as the UI font (OFL) and one set of line icons, no emoji. Performance rules (D9) unchanged. |
| D13 | **General selection** (v0.13) | The item checkbox is selection, not "ticked for the pack". A selection bar acts on it: Build context (pinned + selected), Move, Pin, Delete. Bulk edits are one transaction and one mutation each; deleting 2+ items first takes a safety auto-backup, and nothing is deleted if that fails. |
| D14 | **A current project** (v0.13) | The selected project is remembered locally and shared by every tab. Saves go to it (else the Inbox), the Save button names it, the window opens on it, and Alt+Shift+L inserts its pack. A save can be undone from its toast. |
| D15 | **The pack is always visible** (v0.13, owner's review) | No "build" step: a live pack bar at the bottom of the Items window (pinned + ticked + instructions, size), one main action Insert into chat (Copy, New chat in … in its menu), "Use all N items" when no item is in the pack, "Open pack" for the full view. Ticked = in the pack. |
| D11 | **Daily-use polish choices** (agreed for v0.12) | Shortcuts Alt+Shift+O / S / P (remappable). Alt+Shift+L inserts the standing context (instructions + pinned) of the project whose pack was last built, remembered locally. Split keeps the original conversation. The welcome shows once, only on an empty workspace, with an optional sample project. |
| D10 | **Context pack v2 shape** (agreed for v0.11) | Pinned items first, then ticked items in tick order, with ↑ ↓ for the session (no stored order). No grouping by type; a neutral opening line. Token warnings at ≈8k (amber) and ≈32k (red). "New chat in …" opens a new tab. |
| D9 | **Performance budget for our UI** | No live blur (`backdrop-filter`), small shadows only, fade-only entrances, no hover movement, reduced motion respected, production React in every build. Many users run Chrome with software compositing (VMs, older laptops); on the owner's VM our effects made the extension sluggish. Guarded by `styles.test.ts`. |
| D8 | **Hover save button, not buttons inside the page** | Drawn in our shadow root; the sites' own DOM is never modified. Since v0.10.1 it sits beside the line under the pointer (text) or in the bottom-right corner (code, tables), measured from the browser's own text boxes rather than the sites' layout. |

## Phases

### v0.9 — Foundation: one workspace, every site
Nothing cross-site can work until this phase is done.

- **Storage on the extension origin.** The service worker owns `aiw_db`. A message-based storage client gives the content script the same facade API it uses today, so the repos move and callers barely change. Mutation events become broadcasts, so a change on one tab updates the others.
- **One-time migration.** On first run with v0.9, the extension reads the old chatgpt.com IndexedDB, takes a safety snapshot, imports the data into the extension DB, and then marks the migration done. The old DB isn't deleted until the migration is confirmed. This reuses the existing backup and import code.
- **The orb moves into a Shadow DOM.** It mounts into a shadow root, with CSS loaded inside it. The mount manager and remount handling stay as they are.
- **Host-neutral bootstrap.** The manifest, content-script matches and context-menu patterns cover all three sites. Behavior on a new site that has no adapter yet is plain: the orb works, but there's no per-message saving.
- **Done when:** the same workspace appears on chatgpt.com, claude.ai and gemini.google.com; v0.8 data migrates with nothing lost; and host CSS has no visible effect on the orb.

### v0.10 — Site adapters
- **Adapter interface per site:**
  - Find messages (role, text, code blocks).
  - Get the conversation title and URL.
  - Find the prompt box, insert text into it, and focus it.
- **A "Save" button on each message and each code block**, saving into the selected project (or the Inbox).
- **"Save whole conversation"** as one item, including the conversation's URL.
- **Handling fragility:**
  - Each adapter keeps its selectors in one file.
  - Adapter tests run against hand-written models of each site's page (D7).
  - When something breaks, the extension degrades quietly and shows "adapter unavailable on this page". It never breaks the host site.
- **Done when:** saving works the same way on all three sites.

### v0.11 — Context pack v2 (the core product)
- **Choose what goes in:** per-item checkboxes, ordering, and pinned items that are always included.
- **Per-project instructions:** a standing prompt at the top of every pack.
- **Token estimate** shown live, with a warning when it's large. A local heuristic is enough; no tokenizer download.
- **Insert into the current site's prompt box** through the adapter, with clipboard as a fallback.
- **"New chat with this project"** opens a new chat on the chosen site with the pack already in the prompt box.
- **Done when:** going from "I'm in project X" to "a new Claude/ChatGPT/Gemini chat already has project X's context" takes two clicks.

### v0.12 — Daily-use polish
- **Keyboard shortcuts** through `chrome.commands`: toggle the orb, save the selection, insert the pack.
- **Editing items better.** Saved conversations can be trimmed or split into separate items.
- **Search across everything**, with filters by site and item type.
- **Onboarding:** a first-run screen and an optional sample project.

### v0.13 — UI rework
- **The window:** move it, resize it, remembered per site. Settings (theme: System / Light / Dark). Light and dark themes, Geist font, line icons.
- **The orb menu:** vertical, with the current project, actions and shortcuts.
- **Bulk selection:** select (and shift-select), then Build context, Move, Pin or Delete in one go.
- **The current project:** shared across tabs; the Save button says where a save goes; Undo after saving.
- **The pack bar:** the context pack always in view at the bottom of a project, live, with Insert into chat in one click.

### v1.0.0 — Ship
- **Chrome Web Store listing:** screenshots, a description, and a privacy policy ("nothing leaves your browser").
- **Permissions review:** request only the hosts and APIs we actually use.
- **License decision** (the owner's call). "All rights reserved" doesn't fit a public listing well.
- **Hardening:** a local error log you can export, and a per-site adapter health indicator.
- **The goal after shipping: 10–20 outside users**, whose feedback decides v1.1.

## Not in v1.0 (on purpose)
- Cloud sync and accounts
- Calling model APIs (for example, summarizing or compressing packs with the user's own API key)
- The task pipeline, the companion app, Pro tiers
- Firefox and Safari
- Sites beyond the three

Each of these is a reasonable later step. None of them should come before there's evidence people want the core product.

## How work flows
- Each phase is developed on `feat/v0.x-<name>` (with sub-branches if needed) and lands in `dev` as **one PR**.
- The owner tests `dev` and merges `dev` → `main` for a release that may contain one or more phases. Claude never touches `main` (see `CLAUDE.md`).
- Each phase PR bumps the version and adds a `CHANGELOG.md` entry.

## Progress

| Phase | Status | PR |
|---|---|---|
| v0.9 Foundation | done: merged into `dev`, owner-tested 2026-11-29 | #12 |
| v0.10 Site adapters | done: merged into `dev` (v0.10.0–v0.10.2), owner-tested 2026-11-30 | #14, #15, #16 |
| v0.11 Context pack v2 | done: merged into `dev`, owner-tested 2026-11-30 | #17 |
| v0.12 Daily-use polish | done: merged into `dev` (v0.12.0, v0.12.1) | #19, #20 |
| v0.13 UI rework | done: merged into `dev`, owner-tested 2026-11-30 | #21 |
| v1.0.0 Ship | not started | — |
