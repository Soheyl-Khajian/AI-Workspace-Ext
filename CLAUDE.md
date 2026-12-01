# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Branch rules (non-negotiable)

- **Never touch `main`.** Don't commit to it, push to it, merge into it, rebase it, open a PR against it, or reset it. Only the project owner merges `dev` into `main`, and only after testing and reviewing every change.
- **`dev` is the integration branch.** For Claude, it plays the role `main` would. Work happens on short-lived sub-branches cut from `dev` (`feat/...`, `fix/...`, `refactor/...`). Each one is pushed and opened as a PR **with `dev` as the base**, then merged into `dev`.
- When you open a PR with `gh pr create`, always pass `--base dev`, because the GitHub default base is `main`.
- **One roadmap phase = one PR into `dev`.** A release (`dev` → `main`) may bundle several phase PRs, and only the owner does it.
- `docs/ROADMAP.md` is the agreed plan to v1.0 and the record of its decisions. Read it before starting phase work, and update its Progress table and Decisions in the same PR when they change.
- **Design before important changes.** Before a roadmap phase, a storage or data change, a migration, an architecture move or a new permission, present a short technical design (what changes, data flow, risks and rollback, how the owner will test it) and wait for the owner's OK before writing code. Small local changes don't need this.
- `dev` is allowed to move faster than `main`. The owner's thorough testing happens before `dev` reaches `main`, not on every sub-branch. CI (typecheck, tests, build) should still pass on every PR into `dev`.

## What this is

A Chrome MV3 extension (TypeScript + React, bundled with esbuild) that injects a floating "orb" UI onto `chatgpt.com`, `claude.ai` and `gemini.google.com`, all sharing one workspace. The UI holds local Projects → Items (notes, snippets, tasks, links). It can capture page selections and links through the context menu, and builds Markdown "context packs" that are copied to the clipboard. It has no backend and makes no network calls.

## Commands

Requires Node 22, the version CI uses.

```bash
npm run build        # one-off DEVELOPMENT build into dist/ (wipes dist/ first; production React, readable, dev tools on)
npm run build:release  # what ships: __AIW_DEV__ = false, dev-only tools compiled out
npm run watch        # rebuild on change
npm run typecheck    # tsc --noEmit (there is no linter)
npm test             # vitest run (all tests)
npx vitest run src/storage/index.test.ts   # single file
npx vitest run -t "partial test name"      # single test by name
```

CI (`.github/workflows/ci.yml`) runs typecheck, then test, then build. To try the extension, load the repo root as an unpacked extension in `chrome://extensions`; `manifest.json` points into `dist/`. `dist/` is not tracked.

**Testing notes:** tests default to the node environment. Fixture files load with `?raw` imports (see `src/test/raw-imports.d.ts`). React component tests opt in to jsdom with a `/** @vitest-environment jsdom */` pragma at the top of the file. Storage tests `import "fake-indexeddb/auto"` and use a fresh `IDBFactory` per test. Vitest runs with `silent: "passed-only"`, so console output appears only for failing tests.

## Architecture

### Two execution contexts, one message vocabulary

- **Service worker** (`src/background/serviceWorker.ts`) does the following:
  - Registers the context menus and forwards `CAPTURE_SELECTION` / `CAPTURE_LINK` to the tab.
  - Answers `STORAGE_CALL` (it owns the database), then sends `WORKSPACE_CHANGED` to every *other* open supported tab after a call that committed a mutation.
  - Writes `AUTO_BACKUP_SNAPSHOT` messages to a 5-slot ring in `chrome.storage.local` (`autoBackupWriter.ts`).
  - Runs the one-time `LEGACY_MIGRATE` (`legacyMigration.ts`).
  - Has no DOM access.
- **Content script** (`src/content/bootstrap.ts`, the only content entry point) runs on every site in `src/background/sites.ts`:
  - Mounts the UI inside a shadow root (`injectFloatingUi.ts`).
  - Routes capture messages to `src/capture/captureHandler.ts`.
  - Turns `WORKSPACE_CHANGED` into the `aiw:workspace-changed` document event.
  - On chatgpt.com only, runs the legacy migration (`runLegacyMigration.ts`).
- All message types live in `src/background/messages.ts`.
- Supported sites are listed in `src/background/sites.ts` **and** repeated in `manifest.json`. `sites.test.ts` fails if the two drift.

### Storage: one database on the extension origin

Since v0.9 the workspace is IndexedDB `aiw_db` on the **extension origin**, owned by the service worker and shared by every site. As a consequence, uninstalling the extension erases it.

Storage is layered **client → message → server → facade → repo → idb**:
- `src/storage/index.ts` is the **client** and the only storage module UI code imports. It has the same API as the facade, sends one `STORAGE_CALL` per function, and rethrows the facade's error message word for word. When the server reports `mutated: true`, it calls `notifyMutation()` on the UI-facing bus (`mutationEvents.ts`), which auto-backup subscribes to. Its imports from the server side are type-only, so DB code is never bundled into the content script.
- `src/storage/storageServer.ts` holds `STORAGE_OPS`, the whitelist of reachable facade functions. It runs calls **one at a time** (`runExclusive`), and that serialization is what makes `mutated` exact. A new facade function is unreachable until it's added to `STORAGE_OPS`, and the client needs a matching wrapper.
- `src/storage/facade.ts` holds validation and domain rules: cascading deletes, `getOrCreateProjectByName` for the Inbox, and `mergeWorkspace`. Every successful mutation calls `recordCommit()` (`commitLog.ts`, the service-worker-side counter), **not** `notifyMutation()`. Keeping the two signals separate stops in-process tests from announcing a mutation twice.
- `src/storage/repo/*` are thin IndexedDB adapters with no business logic.
- `src/storage/idb/` holds the DB open logic, a declarative `IDB_SCHEMA` with `DB_VERSION`, and `applyMigrations`. Today migrations are only an additive reconcile pass. Any transforming migration must go in a stepwise `if (oldVersion < N)` block, with tests in `migrations.test.ts`.
- In tests, `src/test/storageTransport.setup.ts` (a vitest `setupFiles` entry) answers the client in-process through a JSON round trip, so storage tests exercise the real RPC path. Message payloads must survive JSON serialization.

**The legacy database:** before v0.9, the workspace lived in `aiw_db` on the chatgpt.com page origin. `content/legacyWorkspaceReader.ts` reads it strictly read-only, and it is **never written or deleted**, because it's the rollback path to v0.8. The service worker snapshots it with reason `pre-migration`, then merges it once. The flag is `aiw_legacy_migration` in `chrome.storage.local`.

### UI layering

`Storage → Controllers → Runtime State → Renderers (React) → DOM`

- **Shadow DOM:** the page gets exactly one element, `#aiw-host`. Its open shadow root holds the stylesheet and `#aiw-floating-root`. Because of that boundary, `document.getElementById` can't see the UI, so look elements up through `src/ui/shared/floatingHost.ts`. Document-level listeners also see `event.target` retargeted to the host, so use `event.composedPath()` for inside/outside checks.
- `src/ui/core/mountManager.ts` keeps one live mount per document. A MutationObserver re-mounts the UI when a site's SPA navigation detaches the host. Every re-mount must call the previous controller's `destroy()` first, because document-level listeners survive root removal and would otherwise stack.
- `src/ui/core/floatingController.ts` is the **composition root**. It builds the object graph (feature controllers, event bindings), owns `renderUi()` and the single React root, and holds the cross-feature glue such as `resolveProjectName`, `openProject`, `reloadAfterImport` and the row-menu coordinator. Dependency injection happens only here.
- `src/ui/core/ReactPanelHost.tsx` is the single React tree. It routes `activePanel` to the Projects, Items, Search, Backup, Pack or Welcome panel, and provides the `WindowChromeContext` (close, move, resize).
- Each `src/ui/features/<feature>/` folder holds the following:
  - `*Controller.ts`: async workflow orchestration. No DOM access.
  - `*State.ts`, `*DraftState.ts`, `*MenuState.ts`, `*RenameState.ts`: module-level runtime state with getters and setters.
  - `*Panel.tsx`: the React view.
- Shared selection state (selected project and item) is in `src/ui/core/sessionState.ts`. It is session-only by design.

Rules the code enforces through structure:
- Anything that must survive a re-render, including half-typed input, belongs in a state module, not in the DOM or in local React state that a re-render could reset. The DOM is a disposable projection.
- **Features don't import sibling features' state.** For example, items must not import `projectsState`. Cross-feature data is passed in as props or callbacks from `floatingController`/`renderUi`. `captureHandler` is the deliberate exception, because it reads selection state and project state to pick the target project.
- After an external change, the UI syncs through document events. A capture reloads projects and dispatches `aiw:projects-updated`. A change from another tab, or from the migration, dispatches `aiw:workspace-changed`; `floatingController` then reloads projects and the selected project's items, keeping selection and drafts. Neither event counts as a mutation.

### Chat sites (adapters)

Everything that reads or touches a chat page goes through a **`SiteAdapter`** (`src/sites/types.ts`), chosen by hostname in `src/sites/registry.ts`.
- **Per-site config:** each site's `src/sites/<site>/selectors.ts` is a `SiteConfig` of selectors and a few small functions. Messages come from `messageSchemes`, one marker scheme per entry, tried in order and never mixed. A match that contains other matches is a container, not a message. Message, role, streaming, code-block, exclusion and prompt-box hooks all live there, and a comment at the top lists what was observed on the live site. `createAdapter.ts` holds the shared logic, so **a site redesign is fixed in that site's `selectors.ts` only**.
- **Markdown conversion:** `htmlToMarkdown.ts` works on a clone of the message and never on the page. It uses Turndown + GFM. Code blocks are swapped for the adapter's raw code, and KaTeX goes through placeholder tokens, because Turndown escapes backslashes.
- **Inserting text:** `insertIntoEditor.ts` sends a synthetic paste, falls back to `execCommand("insertText")` only when nothing handled the paste, and verifies the result with whitespace removed (editors make one `<p>` per line). It **never retries a paste that was handled**, which prevents duplicate text. Mode `"replace"` (v0.13) selects the whole box first so the same paste replaces it (the editor's own Ctrl+Z restores the old text), and verification also requires the old text to be gone. `insertIntoChat` appends by default and, when the box had text, offers "Replace instead" in the toast.
- **Fixtures** in `src/sites/<site>/__fixtures__/` are **hand-written** models of each page. They are not captures: the owner's rule is that nothing captured on their machine goes into the repo. `adapters.test.ts` runs one shared contract against all three sites.
- **UI** (`src/ui/features/chat/`):
  - `saveOverlay.ts` is the hover Save / Save code button. It lives in our shadow root and never inserts into the page. Text: beside the line under the pointer (text-node line boxes via `Range.getClientRects`, never element boxes). Code and tables: inside the bottom-right corner. It re-reads `document.elementFromPoint` rather than holding elements, because sites replace message nodes when streaming ends. Any `requestAnimationFrame` it schedules must reset `frame` when it runs.
  - `chatActions.ts` holds the save and insert workflows on top of `capture/saveToWorkspace.ts`, the one rule for where saves go (selected project, else Inbox).
  - `adapterHealth.ts` provides the orb's degraded dot.
  - `devAdapterCheck.ts` is the Alt+Shift+A report, compiled in only when `__AIW_DEV__` is true.
- **Getting chat actions to panels:** panels receive them as a `ChatBridge` prop from `floatingController`. They never import the chat feature.
- **Live verification (test bench, roadmap B0):** `scripts/test-browser.sh` opens Chrome with a separate test profile (`~/.aiw-test-profile`, outside the repo) that the owner has logged into all three sites, with Claude in Chrome installed and our unpacked extension loaded. Claude drives it through Claude in Chrome (Claude Code started with `--chrome`); a CDP-driven Chrome is stopped by Cloudflare on ChatGPT and Claude, even headed and logged in, so don't use CDP there. After a development build, **Alt+Shift+R** on a supported site reloads the extension and the page (dev builds only, `content/devReload.ts`). Results are read on screen only (D7); test prompts are short ones Claude writes, never the owner's chats.

### Context pack (v0.11)

- **Stored:** `Project.instructions` and `Item.pinned`, written only through `setProjectInstructions` and `setItemPinned`. When the value hasn't changed, these are no-ops that record no mutation, because the pack view saves on blur.
- **Pure logic:** `src/ui/features/pack/buildPack.ts` holds `packOrder` (pinned items first, then selected items in selection order, then the session ↑ ↓ order), `buildPack` (the agreed format) and `estimateTokens` / `packSizeLevel` (about 4 characters per token, about 1 per character for CJK; warnings at 8k and 32k). Session order and instruction drafts live in `packState.ts`.
- **The pack bar (v0.13):** `pack/PackBar.tsx` is the live pack at the bottom of the Items window: summary, Insert into chat (Copy / New chat in … in its menu), "Use all N items" when no item is in the pack, and "Open pack" for the full view. `ReactPanelHost` composes it into `ItemsPanel`'s `packBar` prop, so items never imports the pack feature. It builds its text exactly as the pack view does (same `packOrder`, session order and instruction draft).
- **The panel:** `ContextPackPanel` gets its project, items and ticks as props from `floatingController`, so the pack feature imports no sibling state. `packController` receives reloads, the `ChatBridge` and `openNewChat` by injection.
- **New chat in …:** a tab can't write into another tab, so the flow goes through the service worker (`background/pendingPacks.ts`).
  - `OPEN_CHAT_WITH_PACK` opens the site's new-chat URL in a new tab and keeps the text in `chrome.storage.session` for 60 seconds, keyed by that tab's ID.
  - The new tab's `content/receivePendingPack.ts` sends `TAKE_PENDING_PACK` once. It then waits up to 15 seconds for the prompt box and inserts the text. Nothing is ever sent.

### Daily-use polish (v0.12)

- **Shortcuts:** `manifest.json` `commands` (toggle-orb, save-selection, insert-pack) go to the service worker (`background/commands.ts`), which only forwards `RUN_COMMAND` to the tab. In the tab:
  - `bootstrap` handles save-selection itself, through the right-click capture path.
  - The other two become the `aiw:shortcut` document event, handled in `ui/core/keyboardHandlers.ts`. That module also owns Escape: it acts only when the event comes from inside our UI, and never during an inline edit. Panels that use Escape themselves call `stopPropagation`.
  - `commands.test.ts` keeps the manifest and the code in step.
- **Alt+Shift+L** inserts the standing context (instructions plus pinned items) of the **current project** (v0.13); `aiw_last_pack_project`, set when a pack view is shown, is only the fallback when no project is current.
- **Search:** `filterWorkspace(query, projects, items, filters)`. With a filter set, an empty query browses. The source title is searchable because result rows show it.
- **Transcripts:** the format is defined once in `ui/shared/transcript.ts` (`formatTranscript` / `parseTranscript`, which round-trip exactly). Chat saves write it; Split and Trim read it. Trim state lives in `items/itemsTrimState.ts`.
- **Welcome:** `features/welcome/`. It appears only when there are no projects and `aiw_welcome_shown` is unset, and it's marked as shown when it appears. The sample project reloads projects before opening.

### Auto-backup pipeline

The pieces are kept separate on purpose:
- `autoBackupPolicy.ts`: pure rules that decide *when* a backup is due. These are a 30s debounce, a cap of 20 mutations, and the pagehide event. There's no clock and no I/O.
- `autoBackupController.ts`: wires the policy to the mutation bus, the timers, pagehide and an **injected** transport, with no `chrome.*` calls, so tests need no stubs.
- `buildBackup.ts` and `parseBackup.ts`: the versioned `BackupDocument` format, whose types are in `src/models/backup.ts`.

Import and restore must first `await beforeImport()`, which takes an emergency snapshot. If that snapshot fails, the import is aborted. Deleting 2+ items at once does the same with `beforeBulkDelete()` (reason `pre-bulk-delete`, v0.13).

### UI rework (v0.13)

- **The window and the orb menu are independent** (`floatingUiState`): `orbExpanded` is the small menu above the orb (`core/orbMenu.ts`, plain DOM); `activePanel !== null` is the window. Opening the window closes the menu. A click outside our UI closes both, and a click on the orb closes an open window (owner's review); small menus inside the window close through `ui/shared/useDismiss.ts`. `lastPanel` (never the one-off welcome) is what Alt+Shift+O reopens. Escape closes a row menu, then the orb menu, then the window.
- **Geometry:** `core/windowGeometry.ts` holds the pure rules (default top right, minimum size, header always reachable) and the current geometry. `FloatingPanelShell` moves and resizes by writing the element's style and listening on `window` during the gesture (pointer capture proved unreliable live), then commits **once** on release. The composition root stores it per hostname under `aiw_window_geometry`.
- **Layout follows the window, not the screen:** Items uses a container query on the split body (side by side from 640px).
- **Themes:** `root.css` declares dark tokens, then a `prefers-color-scheme: light` block that overrides colours and shadows only. Components use tokens only.
- **Font:** Geist (OFL, `src/ui/fonts`), registered on the **document** as "AIW Geist" by `content/loadFont.ts`, because `@font-face` inside a shadow root is ignored.
- **Icons:** `ui/shared/icons.tsx` (`<Icon>` for React, `createIconElement` for DOM). No emoji or text glyphs as icons; icon-only buttons carry an `aria-label`.
- **Confirmations:** always `ui/shared/confirmDialog.ts` (our dialog, awaited), never `window.confirm`.
- **Settings:** `features/settings/` (`parseSettings` defaults unknown fields), stored as `aiw_settings` in `chrome.storage.local`, applied by the composition root (`data-theme` on the root: system / light / dark) and followed across tabs. The light tokens appear twice in `root.css` (chosen Light, and System in light mode); `styles.test.ts` keeps the copies identical.
- **Selection:** `itemSelectionState` is general selection with an anchor for shift-click ranges. The bar's bulk actions call `deleteItems` / `moveItems` / `setItemsPinned`: one transaction and at most one mutation each, every id checked before anything is written.
- **Switching:** `items/ProjectSwitcher.tsx` sits in the window header (`FloatingPanelShell`'s `leading` slot; the title stays as the accessible heading). The hover Save button's ▾ (`saveOverlay` deps `targets` / `onChooseTarget`) makes the picked project current, then saves. Both go through `projectsController` (`selectProject` / `restoreProject`).
- **Current project:** stored as `aiw_current_project` in `chrome.storage.local`. `floatingController` restores it after projects load (`projectsController.restoreProject`, which doesn't open the window), persists it from `renderUi` when the selection changes, and follows other tabs through `chrome.storage.onChanged`.

### Compare (v0.14, `docs/design/v0.14-compare.md`)

- **The Compare tab is an extension page** (`dist/compare/compare.html`, entry `src/compare/main.tsx`, D23): it stays alive while answers stream, opens one chat tab per site **in the background** (`chrome.tabs.create({ active: false })`, next to itself), and talks to them directly. The service worker only opens it (`OPEN_COMPARE`, prompt handed over in `chrome.storage.session`, never the URL).
- **Messages:** a chat tab asks once on load (`COMPARE_TAKE_JOB`; only the Compare tab that opened it answers, and each job is handed out once); later rounds go to the same tab (`COMPARE_RUN`); progress comes back as `COMPARE_PROGRESS`; `COMPARE_INSERT` puts text in without sending ("Only <AI>", D24).
- **The chat-tab side** is `content/compareJob.ts`: wait for the prompt box, settle, insert in **replace** mode (retried: replace can't duplicate), `adapter.send()` **once** (verified, never retried, D16), then follow the reply. Hidden tabs (live, Dec 2026): Chrome runs their timers about once a second, Gemini applies a paste late and keeps its "writing" marker until shown. So: a longer insert check when hidden, a reply unchanged for 10 s in a hidden tab is **done but unsettled** (followed until the site settles; can't be picked until then; "Open chat to finish"), and a newer job ends the previous job's after-done watching.
- **`send()`** is a per-site `sendButton` selector list in each `selectors.ts` (the only thing in the extension that presses Send).
- **Pure parts:** `compareSession.ts` (session model, `roundText` for D25: the others get the pick as context), `compareController.ts` (tabs, jobs, retry in a NEW chat, continue), `disagreement/` (claims → best-first alignment → agree / differ / only one, no AI call). Views: `ComparePage.tsx`, `DisagreementViews.tsx`, `MarkdownView.tsx` (React elements only, never `innerHTML`: answers are untrusted).
- **Storage:** DB v3 adds the `compareSessions` store; `saveCompareSession` / `listCompareSessions` (saved only when an answer finishes or a pick changes). A pick is also an ordinary item (current project, else Inbox). Sessions are **not in backups yet** (v0.19, with the leaderboard).
- **Test bench (dev builds only, `content/devCompareHook.ts`):** Claude in Chrome can't open extension pages, so **Alt+Shift+K** in a chat tab starts Compare with the prompt box's text and asks at once (`@gemini,claude …` limits the sites; `!pick claude`, `!again …`, `!only …`, `!retry gemini` drive the open session), and every tab mirrors a summary of the session in `<html data-aiw-dev-compare>`. Compiled out of releases, like Alt+Shift+R and Alt+Shift+A.

### Styles and performance

Our UI floats over pages that change constantly. Many users run Chrome with **software-only compositing** (VMs, older laptops, blocklisted GPUs); the owner measured the extension as sluggish there until v0.10.2. The rules (roadmap D9):
- **No `backdrop-filter`.** Surfaces are opaque.
- **Small shadows only**, with a blur radius of 28px or less.
- **Entrances fade only**, with no movement on hover.
- **Reduced motion is respected** (rule at the end of `floatingShell.css`).
- `src/ui/styles/styles.test.ts` enforces the first two. It reads the CSS from disk (types in `src/test/node-fs.d.ts`), because Vitest gives tests CSS imports as empty strings.
- `build.mjs` always defines `process.env.NODE_ENV` as `"production"`, so React's dev build is never shipped.
- The Compare tab's styles are `src/ui/styles/compare/compare.css` (so `styles.test.ts` guards them too); site and map colours are tokens in `root.css`.
- **Brand identity:** the window and menus are neutral (v0.13); what marks them as ours is the orb, the brand-blue Save button and toast bar, and one accent primary action per view. The hover Save button sits **beneath** the window (z-index), so it never draws over it.

## Conventions

- Most files open with a banner comment that lists the file's responsibility, what it must not do, and its data flow. Respect those boundaries, and update the banner when a file's role changes.
- Commits use Conventional Commits with scopes (`feat(items): …`, `refactor(ui): …`, `chore(release): …`).
- Releases: bump `version` in **both** `package.json` and `manifest.json`, and add a `CHANGELOG.md` entry (Keep a Changelog format). Pushing a `v*` tag makes `release.yml` build a loadable zip and attach it to a GitHub pre-release.
- `docs/SPEC.md` is the frozen original MVP spec and doesn't describe current behavior. Use the README and CHANGELOG instead.
