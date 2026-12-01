# Changelog

All notable changes to this project are documented in this file.

The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.14.0] - 2026-12-01

### Added

- **Compare: ask ChatGPT, Claude and Gemini at once.** "Ask all three"
  (orb menu, or **Alt+Shift+C** to take what's in the prompt box) opens
  a Compare tab. Choose the sites and whether to include the current
  project's context, and click **Ask all three**: each site gets a new
  chat in your own account, in a background tab, with your prompt sent
  for you (explained the first time). The answers stream in side by
  side, each with its status; a problem (not logged in, no Send
  button, no answer…) is explained in its column, with **Retry** in a
  new chat.
- **The disagreement map.** Once two answers are done, a strip shows
  how many points they agree on, differ on, or only one of them said,
  and the top differences side by side ("Hotel per night: €120 · €130 ·
  €140"); the answers are underlined in the same colours. **All
  differences** lists every point. It's worked out on your computer
  from the answers' amounts, numbers, years and names (no AI call),
  and says so when there is little to compare.
- **Pick the best answer.** It's saved to the current project (or the
  Inbox) as an item with a link to its chat; the header counts your
  picks per AI in this project.
- **Continue.** Ask all three again (the ones you didn't pick get your
  pick as context first), or continue with only the AI you picked: its
  chat opens with your prompt in the box, not sent. Earlier rounds stay
  viewable.

### Changed

- The extension database is version 3: a new store keeps Compare
  sessions. Nothing existing changes.

### Fixed
- Inserting into a prompt box that already has text now starts on a new paragraph, after a blank line. Before, the text was glued to the end of your draft ("…draftHere is context…") on all three sites.
- A toast no longer covers the window: when the window is under its usual spot, it moves to the window's left (or above or below it).
- The ▾ on the hover Save button is now one of our line icons instead of a text character.

## [0.13.0] - 2026-11-30

### Added

- **A movable, resizable window.** Drag the header to move it, drag an
  edge or a bottom corner to resize it, double-click the header to put
  it back. Each site remembers its own placement. Clicking outside it or
  on the orb closes it.
- **Select several items at once.** Tick items (shift-click selects a
  range, or select all), then Build context, Move, Pin or Delete them
  together. Deleting several items first saves a safety copy, listed in
  Backup and restore.
- **A current project, shared by every tab.** The project you pick
  stays current across pages and tabs. Saves go there (or the Inbox
  when there's none), and the Save button says so: "Save to Website
  redesign". **Alt+Shift+L** inserts the current project's pack.
- **Undo after saving** from a chat, in the toast.
- **Replace what's in the prompt box.** Inserting into a box that
  already has text adds to it, and the toast offers **Replace
  instead**; the pack's ▾ menu also has **Replace prompt box**. Ctrl+Z
  in the box brings your text back. Nothing is ever sent.
- **Settings**, from the orb menu. First setting: the theme (System,
  Light or Dark), saved and shared by every tab.
- **Switch project from the window's header.** The current project's
  name opens a list: find a project, pick one, or start a new one.
- **Save into another project in one click** with the ▾ next to the
  Save button; that project becomes the current one.
- **The context pack is always in view.** A bar at the bottom of a
  project's window shows what's in the pack (pinned and ticked items,
  instructions) and its size, live as you tick. **Insert into chat** is
  one click; its menu has Copy and "New chat in ChatGPT / Claude /
  Gemini". With no items in the pack, **Use all N items** builds one in
  a click. "Open pack" shows the instructions, order and preview.

### Changed

- **Confirmations are our own dialog**, not the browser's prompt
  (deleting items or a project, splitting a chat, replacing the
  workspace from a backup).
- Toasts stay longer (4 s; 8 s when they offer Undo).
- **The pack view matches the pack bar**: one Insert into chat, with
  Replace prompt box, Copy and New chat in … in its menu.
- The Projects list marks the **Current** project (the old "deselect"
  button is gone: pick another project, or Inbox, instead).
- "New project…" (in the header switcher and the Save ▾ menu) opens
  Projects with the name field ready; Search opens ready to type;
  arrow keys move through the orb menu and other menus.
- **New look.** Light and dark themes that follow your system, the
  Geist font (bundled, no download), line icons instead of emoji,
  denser 32px controls and 36px rows.
- **The orb opens a menu** (current project, Open workspace, Search,
  Insert context pack, Backup and restore) instead of the radial fan.
  **Alt+Shift+O** now opens or closes the window itself.
- **Items fit the window's width**: side by side when wide; when
  narrow, the list or the open item.
- The checkbox on an item is now selection, and a ticked item is in the
  pack; pinned items are always in it through their pin, so their box is
  no longer locked. The separate "Build context" and "Context pack (n)"
  buttons are gone: the pack bar replaces both.

## [0.12.1] - 2026-11-30

### Fixed

- **Escape works when you use the panels normally.** Panels now take
  keyboard focus when they open, and Escape closes the open menu, the
  panel, then the orb, also when pressed in the page while the orb is
  open (but never in the site's prompt box, which keeps its Escape).
- **The pack shortcut is now Alt+Shift+L.** Chrome reserves
  Alt+Shift+P, so it opened a new tab instead. If the shortcut does
  nothing after updating, set it at chrome://extensions/shortcuts.
- **Split into items asks first**, saying how many items it will add
  and that the conversation is kept.

## [0.12.0] - 2026-11-30

### Added

- **Keyboard shortcuts**: **Alt+Shift+O** opens or closes the orb,
  **Alt+Shift+S** saves the selected text, **Alt+Shift+P** puts the
  instructions and pinned items of the project whose pack you last
  built into the chat's prompt box (nothing is sent). Change them at
  chrome://extensions/shortcuts.
- **Escape** inside the extension closes the open menu, then the
  panel, then the orb. Escape in the site's own page is left alone.
- **Search filters**: by site (ChatGPT, Claude, Gemini, or "Not from a
  chat") and by item type. With a filter picked, results show without
  typing. Results now show each item's type, site, project and source.
- **Split a saved conversation** into one item per message, keeping
  the conversation, or **Trim** it by removing messages.
- **First-run welcome**: on an empty workspace, a short guide to the
  extension and its shortcuts, with an optional sample project to try
  the context pack straight away.

### Fixed

- Text saved with right-click (and now Alt+Shift+S) records which chat
  site it came from, so the site filter finds it.

## [0.11.0] - 2026-11-30

### Added

- **Project instructions**: a standing prompt for each project ("You're
  helping me build X…"), always at the top of its context pack. Edit it
  in the pack view; it's saved when you click away.
- **Pinned items**: pin an item from its row menu and it's always in
  the project's pack, without ticking. Pinned rows show 📌.
- **The context pack view**: Build context now shows the pack instead
  of copying it straight away: instructions, then pinned items, then
  ticked items in the order you ticked them (↑ ↓ to reorder, ✕ to
  remove), a token estimate per item and in total (amber over ~8k,
  red over ~32k), and a preview of exactly what will be inserted.
- **Insert into this chat** and **Copy** from the pack view.
- **New chat in ChatGPT / Claude / Gemini**: opens a new tab with the
  pack already in the prompt box. Nothing is sent; the pack is handed
  to the new tab once, in memory, and then deleted.

### Changed

- The pack's format: a short opening line, Instructions, then Context
  in your order (each heading shows the item type), instead of
  grouping by type.

## [0.10.2] - 2026-11-30

### Fixed

- **Much faster on modest machines.** The extension shipped React's
  development build and drew a live blur behind every panel, button
  and toast. On computers where Chrome draws without the graphics
  card (virtual machines, older laptops) that made everything
  sluggish. Both are gone: about 5× less code per tab, and creating a
  project went from ~97 ms to ~46 ms in our measurements.

### Changed

- **A look of its own.** Panels have a solid blue-slate surface, a
  blue edge and a thin blue strip on top, so they read as AI
  Workspace over any site, light or dark. The Save button is a solid
  blue pill with a small orb dot, and confirms with "Saved ✓".
- **Toasts appear above the orb**, no longer on top of the sites'
  prompt boxes, and carry the same blue mark.
- Animations are simple fades, with no movement on hover, and they're
  off entirely if your system asks for reduced motion.

## [0.10.1] - 2026-11-29

### Fixed

- **The Save button sits next to the text again.** It now appears
  beside the line you're pointing at, just right of the paragraph or
  list item, and inside the bottom-right corner of code blocks and
  tables. Before, on ChatGPT and Claude it could land at the top of
  the screen, and on Gemini at the far right of the panel.
- **The Save button no longer freezes after scrolling.** Scrolling
  while it was visible stopped it from ever updating until the page
  was reloaded.
- **The Save button no longer vanishes when a reply finishes.** The
  sites replace a reply's elements when it's done; the button now
  follows what's under the pointer.
- **A wrapper around messages is never mistaken for a message.** On a
  page where a container carried the same marker as the messages, the
  whole conversation could be treated as one message.

## [0.10.0] - 2026-11-29

### Added

- **Save from the chat**: hover any reply or prompt on ChatGPT, Claude
  or Gemini and a small **Save** button appears beside it; over a code
  block it becomes **Save code**. Messages are saved as clean Markdown
  (lists, tables, code blocks with their language, math as TeX), code
  blocks as fenced code titled by language. While a reply is still
  being written the button reads "Still writing…" and waits.
- **Save this chat**: from a project's Items panel, save the whole
  conversation as one transcript, a new **conversation** item type.
- **Insert into chat**: from any item, put its text into the site's
  prompt box (without sending it). If the prompt box can't be reached,
  the text is copied instead and a toast says so.
- **Where it came from**: items saved from a chat remember the site,
  the conversation title and its link.
- **Health check**: if a site changes its page and the extension can
  no longer read it, the orb shows a small dot and explains why in its
  tooltip, instead of failing silently.
- **Adapter check** (development builds only): Alt+Shift+A shows, on
  screen only, what the extension reads from the current chat page.

### Changed

- Right-click capture and the new save buttons share one save path:
  an item saved into the project you're looking at now appears in its
  list immediately.
- Adds Turndown (MIT) for HTML → Markdown conversion.
- The test suite grows from 229 to 319 tests. Site support is tested
  against hand-written models of each site's page; nothing captured
  from a real account is in the repo.
- Release builds now use `npm run build:release`, which leaves out
  development-only tools.

## [0.9.0] - 2026-11-29

### Added

- **Claude and Gemini**: the orb now runs on `claude.ai` and
  `gemini.google.com` as well as `chatgpt.com`, and all three show
  the **same workspace**. Right-click capture works on all three.
- **Live sync between tabs**: a change made in one tab appears in
  every other open tab of a supported site without a reload.
- **One-time workspace move**: the first time you open chatgpt.com
  with v0.9, your existing workspace is copied into the extension's
  own storage, after a "pre-migration" safety snapshot is saved to the
  backup ring. A toast confirms what was moved. Nothing is moved
  unless that snapshot succeeds, and a failed move retries on the
  next load. If you had already used the extension on Claude or
  Gemini, both workspaces are merged and their Inboxes combined.

### Changed

- **Storage moved to the extension**: the workspace now lives in the
  extension's own IndexedDB, reached from every site through the
  service worker, instead of in chatgpt.com's site storage.
  **Consequence: uninstalling the extension now erases the workspace**
  (and its automatic snapshots). Export a backup before uninstalling.
- **Style isolation**: the floating UI renders inside a shadow root,
  so a site's CSS can no longer change how it looks and its styles
  can no longer leak into the site.
- The test suite grows from 193 to 229 tests; the existing storage
  tests now run through the real client/server message path.

### Kept on purpose

- The old chatgpt.com database is **left untouched** (never written or
  deleted) so downgrading to v0.8 still finds your data as it was
  before the move. It will be removed in a later release.

## [0.8.0] - 2026-08-21

### Added

- **Enter to add**: the items create form now submits with Enter in
  the title field — type, hit Enter, keep capturing.

### Changed

- **The React migration completes**: the Search, Projects, and Items
  panels join Backup as React components — every panel is now
  rendered by a single React root. Panel entrance animation is owned
  by the shell itself, so background re-renders can no longer eat it.
- **Adaptive discipline**: single-line inputs, buttons, and list rows
  across all panels now meet a 44px touch minimum — minimums, not
  fixed heights, so everything collapses gracefully at any panel
  width.
- The test suite grows from 138 to 193 tests; all four panels are
  covered by browser-DOM component tests.

### Removed

- **The vanilla panel layer**: the panel render coordinator, the
  vanilla shell and state-node factories, the entrance-replay hack,
  the `#aiw-orb-panels` container, and the fixed item-row-height
  token are gone. One renderer owns the screen.

## [0.7.0] - 2026-08-17

### Added

- **Restore from automatic snapshots**: the Backup panel now lists the
  auto-backup ring — when each snapshot was saved and why — with a
  per-snapshot Restore. Restoring validates the snapshot, asks for
  confirmation, saves a pre-restore safety snapshot first (and aborts
  rather than proceed unprotected), then replaces the workspace and
  reloads the UI.
- **Release pipeline**: pushing a version tag now builds, tests, and
  packages the extension, attaching a ready-to-load zip to a GitHub
  pre-release.

### Changed

- **The React migration begins**: a React root now renders beside the
  vanilla renderer, and the Backup panel is the first panel converted.
  Remaining panels migrate in v0.8.
- The Backup panel's export/import controls now sit at the top of the
  panel body (previously the bottom) — a deliberate fix of a latent
  layout quirk in the old renderer.
- `dist/` is no longer tracked in the repository; install from a
  release zip or build from source.
- The test suite grows from 116 to 138 tests and gains a browser-DOM
  lane (jsdom + Testing Library) for React components.

## [0.6.0] - 2026-08-14

### Added

- **Automatic backups**: every workspace change now schedules a
  snapshot — after a quiet period (30s), at a hard cap (every 20
  changes), and on page hide. Snapshots land in a 5-deep ring in
  `chrome.storage.local` (newest first, stamped with time and
  reason), which lives in the extension origin and survives clearing
  the site's data.
- **Pre-import emergency snapshot**: importing a backup file first
  snapshots the current workspace; if that snapshot cannot be saved,
  the import aborts rather than proceed unprotected.
- **Typed items**: items are notes, snippets, tasks, or links, and
  capture provenance travels with them — source page URL, source
  title, and how the item was created.
- **"Save link to workspace"**: a second context-menu entry captures
  a right-clicked link as a link item; selection capture now records
  the source page and its title.
- **Type-aware UI**: item rows show a type glyph, and the detail
  column gains a provenance strip — "From <source page>" on captured
  items, plus an "Open link" anchor on link items.

### Changed

- IndexedDB schema v1 → v2: the items store gains a `by_type` index;
  the migration preserves existing data and back-fills the new index.
- The test suite grows from 81 to 116 tests, covering the mutation
  bus, the auto-backup writer and controller, and schema migrations.

## [0.5.0] - 2026-08-03

### Added

- **Row "…" menus**: project rows get Rename / Delete and item rows get
  Move to… / Delete, replacing the always-visible rename (✎) and
  delete (×) strips. Menus are projected from state, so background
  re-renders can't close them; at most one menu is open across the
  whole UI; menus close on every panel switch and orb collapse; and
  outside clicks dismiss in layers (the first closes the menu, the
  second collapses the orb).
- **In-place move picker**: "Move to…" morphs the open menu into a
  capped, scrollable list of target projects (the current project is
  excluded, with a "No other projects" placeholder) and delegates to
  the existing move workflow and toast.

### Changed

- **The item detail column now owns only content** (title, content,
  save): the Project select is removed and moving an item belongs
  solely to the row menu's move picker. The content textarea absorbs
  the freed height.
- Row menus cannot open while an inline rename is active.

## [0.4.0] - 2026-08-03

### Added

- **Master-detail items panel**: item details render in a second column
  beside the items list, so the list stays visible and scrollable while
  editing. Selecting an item swaps the detail column's subject in place,
  and the separate item-detail panel is retired.
- **Fixed panel geometry**: panels use a fixed size (1050×680, clamped to
  the viewport) instead of content-driven bounds, so the layout stays
  stable across panels and states.

### Changed

- **`panels.css` split into role and feature files** under
  `src/ui/styles/panels/` (base, rows, projects, forms, items, buttons,
  context, search, backup, toast) with a byte-identical rule stream; the
  manifest exposes the folder via a wildcard.
- Item rows are fixed-height (40px), single-line with ellipsis; the list
  column is fixed at 320px.

### Fixed

- The items list keeps its scroll position across re-renders (checkbox
  toggles, saves, deletes) instead of jumping back to the selected row;
  the position resets only when switching projects.
- Action pill hover uses an opaque surface, so it no longer turns white
  over light host pages.
- All scrollables inside panels (body, list column, textareas) share one
  scrollbar treatment; textareas previously rendered unstyled browser
  scrollbars, and scrollbar tracks no longer show the text I-beam cursor.
- Panel entrance animation no longer gets cancelled when a panel's
  opening triggers an immediate data load (search panel appeared
  with no animation at all).

## [0.3.0] - 2026-08-01

### Added

- **Workspace search**: a search panel on the orb that matches items across
  all projects by title and content, backed by a new `listAllItems` storage
  door and a test-first matching contract.
- **Search → project navigation**: search result rows are clickable and open
  the matched item's project directly in the Items panel.
- **Move items between projects**: the item detail panel shows a project
  selector alongside the item's fields; picking a different project moves the
  item, returns to the source project's items list, and confirms with a
  "Moved to X" toast. Everything except the item's project and `updatedAt` is
  preserved, and unsaved detail edits survive the move. The native dropdown is
  pinned to the anchored-glass theme so it stays readable on any host page.
- **`moveItemToProject` storage door**: the only API that changes an item's
  `projectId` (`updateItem` deliberately ignores it). Strict target-project
  validation; moving an item to the project it already lives in is a no-op.
- **Test harness and contract suites**: Vitest infrastructure with 56 tests
  across 5 files pinning the rename-draft, form-draft, and search-matching
  state contracts, the full `parseBackup` validation contract, and the
  storage facade contract (run against real IndexedDB semantics via
  `fake-indexeddb`, with per-test database isolation and deterministic
  clocks).
- **CI stale-dist guard**: the pipeline fails when the committed `dist/`
  bundle doesn't match a fresh build.

### Fixed

- Inline project rename no longer breaks when draft updates arrive outside an
  active rename edit; `setRenameDraft` now guards against calls with no edit
  in progress.

## [0.2.0] - 2026-07-27

### Added

- **Project context breadcrumb**: project-scoped panels (Items, Item Detail)
  show which project they belong to in the panel header; opening Items with no
  project selected shows a "Select a project" state that links back to the
  Projects panel.
- **Deselect strip**: the selected project row shows a control to release the
  selection without having to select a different project.

### Changed

- **Design system retheme**: all styles tokenized (role-named custom
  properties, `color-mix()`-derived color families) under an "anchored glass"
  theme; elliptical action fan anchored to the orb; panels centered on the
  viewport; build-context bar moved into the items panel header.
- **Inline project rename is state-driven**: renaming now survives UI
  re-renders. Enter commits, Escape cancels, clicking away commits changed
  text and cancels unchanged text; committing an empty or unchanged name
  cancels instead of writing.
- **In-flight form text survives re-renders**: create-project, create-item,
  and item-detail inputs no longer lose typed text when the UI re-renders in
  the background (e.g. after a capture).
- **Items loading indicator is delayed**: "Loading items…" appears only when
  loading exceeds a perception threshold, removing the indicator flash on
  fast loads.

### Fixed

- `animations.css` was missing from `web_accessible_resources`, silently
  disabling all entrance animations.
- Panel entrance animation no longer replays on every same-panel re-render;
  it plays only when the active panel actually changes.
- Duplicate project names (e.g. two "Inbox" projects) now resolve
  deterministically to the oldest project instead of an arbitrary match, so
  captures always land in the same Inbox.

## [0.1.0] - 2026-07-20

Initial MVP release.

### Added

- **Floating orb UI** injected on `chatgpt.com` that expands into action buttons
  and panels and collapses on outside click.
- **Projects**: create, rename, select, and delete, with cascade deletion of a
  project's items.
- **Items**: typed items with a title and content — create, edit via a detail
  view, select, and delete.
- **Capture from page**: save selected text on `chatgpt.com` as an item via the
  right-click menu, routed to the selected project or an auto-created **Inbox**.
- **Build context**: assemble a project's items into a context pack copied to the
  clipboard.
- **Backup & restore**: export the workspace to JSON and import to fully restore
  it.
- **Local-first persistence** via IndexedDB, scoped to the `chatgpt.com` origin;
  runtime UI state is rebuilt from storage on load.
- **Resilience hardening**: survives ChatGPT's in-app navigation by
  automatically re-mounting the UI, guards against duplicate content-script
  injection, and makes Inbox creation atomic to prevent duplicate projects.

[Unreleased]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.8.0...HEAD
[0.8.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Soheyl-Khajian/AI-Workspace-Ext/releases/tag/v0.1.0
