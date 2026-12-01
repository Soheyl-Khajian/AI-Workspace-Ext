# AI Workspace

> A local-first Chrome extension that adds one persistent workspace on top of
> ChatGPT, Claude and Gemini — organize captured information into projects and
> items without leaving the chat, and take it with you between assistants.

**Status:** `v0.14.0` · source-available (all rights reserved — see [License](#license))

AI Workspace injects a lightweight floating UI onto `chatgpt.com`, `claude.ai`
and `gemini.google.com` where you can keep project notes and snippets right next
to your conversations. All three sites share the same workspace. Everything is
stored locally in your browser — no account, no backend, no data leaving your
machine.

<!-- TODO: add a screenshot or short GIF of the orb + panels here, e.g.: -->
<!-- ![AI Workspace floating UI](docs/screenshot.png) -->

## Features

- **Floating orb and window** — a small orb on every supported site opens a
  menu and a workspace window you can **move and resize** (each site remembers
  its placement). Light and dark themes follow your system, or pick one in
  **Settings**. It renders in its own shadow root, so the site's
  styles can't change it.
- **One workspace, three assistants** — ChatGPT, Claude and Gemini show the same
  projects and items, and a change in one tab appears in the others live.
- **Projects** — create, rename (inline — Enter commits, Escape cancels),
  select, and delete projects. Deleting a project cascades to its items so
  nothing is left orphaned.
- **A current project** — the project you pick stays current across pages and
  tabs. The orb menu and the window's header show it, saves go there, and the
  Save button says so ("Save to Website redesign").
- **Items** — typed items (notes, snippets, links, tasks, saved chats) with a
  title and content: create, edit and save them. **Select several** (shift-click
  for a range) to build context from them, move, pin or delete them together.
- **Capture from the page** — select text on any supported site, right-click, and save
  it as an item. It goes into your current project, or into an auto-created
  **Inbox** project if there's none.
- **Save from the chat** — hover a reply on ChatGPT, Claude or Gemini and click
  **Save to <project>** (or **Save code to <project>** over a code block); the
  toast offers **Undo**. It's saved as clean Markdown,
  with the site and conversation it came from. **Save this chat** in a project's
  Items panel saves the whole conversation as one transcript.
- **Insert into chat** — put any item's text into the site's prompt box, ready
  to send (or copied, if the prompt box can't be reached).
- **Context pack** — each project has standing **instructions** and **pinned**
  items that are always included; select more items for a particular chat.
  **Build context** shows the pack in order with a token estimate (and a warning
  when it's large), then **inserts it into the chat**, copies it, or opens a
  **new chat on ChatGPT, Claude or Gemini** with the pack already in the prompt
  box. Nothing is ever sent for you.
- **Compare: ask all three at once** — **Ask all three** (orb menu, or
  **Alt+Shift+C** with your question in the prompt box) opens a Compare tab:
  your prompt goes to ChatGPT, Claude and Gemini in new chats in your own
  accounts, and the answers stream in side by side. A **disagreement map**
  shows where they agree, where they differ (amounts, numbers, years, names)
  and what only one of them said. **Pick** the best answer to save it to your
  project, then ask all three again (the others get your pick as context) or
  carry on with just that one.
- **Keyboard shortcuts** — **Alt+Shift+O** opens or closes the window,
  **Alt+Shift+S** saves the selected text, **Alt+Shift+L** puts the current
  project's pack in the chat, **Alt+Shift+C** asks all three. Change them at `chrome://extensions/shortcuts`.
  Escape closes a menu, then the window.
- **Search with filters** — by site (or "not from a chat") and by item type;
  pick a filter to browse without typing.
- **Split and trim conversations** — turn a saved chat into one item per
  message (the chat is kept), or remove the messages you don't need.
- **First-run welcome** — a short guide and an optional sample project.
- **Backup & restore** — export your entire workspace to a JSON file and import
  it to fully restore your data.
- **Automatic snapshots & restore** — every change schedules a snapshot
  into a 5-deep ring that survives clearing the site's data; the Backup
  panel lists them and can restore any one, after saving a safety copy
  first.
- **Local-first** — all data lives in IndexedDB in your browser; runtime UI state
  is rebuilt from storage on every load.
- **Resilient** — the UI survives each site's in-app navigation (auto-remounts if
  the page detaches it), guards against double-injection and duplicate-project
  races, and never loses your half-typed text to a background refresh. Loading
  indicators appear only when loading is actually slow — no flashing.

## Data & privacy

All data is stored locally in the **extension's own IndexedDB** (since v0.9),
shared by every supported site. There is no backend, no telemetry, and no
external network calls of its own. Since your only copy is local, use
**Export** to keep backups.

**What is ever sent:** only Compare's **Ask all three** sends anything, and
only when you click it: your prompt (and your project's context, if you tick
it) goes to the chat sites you chose, in new chats in your own accounts,
exactly as if you had typed it there. Nothing else in the extension presses
Send.

> **Uninstalling the extension erases your workspace** (and its automatic
> snapshots), because the data belongs to the extension. Export a backup first.
>
> Upgrading from v0.8: your old workspace lived in `chatgpt.com`'s site storage.
> It is copied over automatically the first time you open chatgpt.com with v0.9,
> and the old copy is left untouched as a fallback.

## Product model

```
Workspace
└── Projects
    └── Items
```

- A **Project** is a container.
- An **Item** is a saved piece of information that belongs to exactly one
  project.

### Data models

**Project**

| Field       | Notes                   |
| ----------- | ----------------------- |
| `id`        | unique                  |
| `name`      | non-empty               |
| `createdAt` | timestamp               |
| `updatedAt` | timestamp (set on edit) |

**Item**

| Field       | Notes                          |
| ----------- | ------------------------------ |
| `id`        | unique                         |
| `projectId` | owning project                 |
| `type`      | item type                      |
| `title`     | may be empty                   |
| `content`   | may be empty                   |
| `meta`      | capture metadata (e.g. source) |
| `createdAt` | timestamp                      |
| `updatedAt` | timestamp (set on edit)        |

## Installation (load unpacked)

Not on the Chrome Web Store yet. To run it:

**Option A — from a release (no build needed)**

1. Download the `ai-workspace-ext-vX.Y.Z.zip` asset from the latest
   [release](../../releases) and unzip it. It contains the built extension,
   ready to load.
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the unzipped folder (the one containing
   `manifest.json`).
5. Open or reload `https://chatgpt.com`, `https://claude.ai` or
   `https://gemini.google.com` — the orb appears in the corner.

**Option B — build from source** (see below), then load the project folder the
same way.

## Build from source

Requirements: [Node.js](https://nodejs.org) 22+ and npm.

```bash
npm install     # install dev dependencies
npm run build   # one-off build into dist/
npm run watch   # rebuild on change during development
```

The build ([esbuild](https://esbuild.github.io/)) bundles the TypeScript entry
points into IIFE bundles under `dist/`, then copies the UI shell HTML and styles
into `dist/ui/`. Load the project root as an unpacked extension as described
above.

## Architecture

The UI follows a one-directional layering:

```
Storage → Controllers → Runtime State → Renderers → DOM
```

- **Storage** — persistence only.
- **Controllers** — orchestrate workflows.
- **Runtime state** — the current in-memory UI state (selection, active panel,
  in-flight edits and drafts); rebuilt from storage on load.
- **Renderers** — turn state into DOM.

Anything that must survive a re-render is state: which panel is open, which
project is selected, which row is being renamed, even half-typed form text.
The DOM is treated as a disposable projection of that state.

Storage itself is further layered **client → service worker → facade → repo →
IndexedDB**. The database lives on the extension origin and is owned by the
service worker; content scripts on every site reach it through a thin storage
client with the same API, over Chrome messaging. The facade owns validation and
domain rules, while the repo layer stays a thin, predictable adapter over
IndexedDB with no business logic.

### Project structure

```
src/
  background/   Service worker: context menus, storage RPC, cross-tab
                broadcast, auto-backup writer, legacy migration
  content/      Content-script entry: bootstrap, shadow-DOM injection,
                legacy workspace reader
  capture/      Save path shared by every capture (selected project or
                Inbox), right-click capture handler
  sites/        One adapter per chat site: selectors.ts (what changes when
                a site does), shared adapter logic, HTML -> Markdown,
                prompt-box insertion, hand-written page fixtures
  ui/
    core/       Mount lifecycle, floating controller, DOM, UI state
    features/   Feature controllers: projects, items, backup, search,
                chat (hover save button, save/insert actions, health)
    shared/     Small shared helpers (e.g. toasts)
    styles/     Floating UI CSS
  storage/
    index.ts    Storage client (public API, forwards to the service worker)
    facade.ts   Validation + domain rules (runs in the service worker)
    storageServer.ts  Whitelisted, serialized operation table
    repo/       Thin IndexedDB adapters (projects, items, backup)
    idb/        DB open / migrations / schema / promise helpers
  models/       Domain types (Project, Item)
build.mjs       esbuild build + asset copy
manifest.json   MV3 manifest
```

## Tech stack

- **TypeScript** (strict), targeting Chrome 120+
- **React** for the floating panel UI, rendered inside a shadow root
- **esbuild** for bundling
- **Chrome Extensions Manifest V3** (service worker + content script)
- **IndexedDB** for local persistence

## Roadmap

The plan to v1.0, its agreed decisions and progress are in
[docs/ROADMAP.md](docs/ROADMAP.md). In short: one project memory across
ChatGPT, Claude and Gemini — per-message saving (v0.10), a context pack you
can insert straight into any of them (v0.11), daily-use polish (v0.12), then
a Chrome Web Store release (v1.0).

## License

All rights reserved. This source is publicly viewable but is **not** currently
licensed for use, modification, or redistribution. A formal license may be added
in a future release.

© 2026 Soheyl Khajian. All rights reserved.
