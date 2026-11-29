# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Branch rules (non-negotiable)

- **Never touch `main`.** Don't commit to it, push to it, merge into it, rebase it, open a PR against it, or reset it. Only the project owner merges `dev` into `main`, and only after testing and reviewing every change.
- **`dev` is the integration branch.** For Claude, it plays the role `main` would. Work happens on short-lived sub-branches cut from `dev` (`feat/...`, `fix/...`, `refactor/...`). Each one is pushed and opened as a PR **with `dev` as the base**, then merged into `dev`.
- When you open a PR with `gh pr create`, always pass `--base dev`, because the GitHub default base is `main`.
- **One roadmap phase = one PR into `dev`.** A release (`dev` → `main`) may bundle several phase PRs, and only the owner does it.
- `docs/ROADMAP.md` is the agreed plan to v1.0 and the record of its decisions. Read it before starting phase work, and update its Progress table and Decisions in the same PR when they change.
- `dev` is allowed to move faster than `main`. The owner's thorough testing happens before `dev` reaches `main`, not on every sub-branch. CI (typecheck, tests, build) should still pass on every PR into `dev`.

## What this is

A Chrome MV3 extension (TypeScript + React, bundled with esbuild) that injects a floating "orb" UI onto `chatgpt.com`. The UI holds local Projects → Items (notes, snippets, tasks, links). It can capture page selections and links through the context menu, and builds Markdown "context packs" that are copied to the clipboard. It has no backend and makes no network calls.

## Commands

Requires Node 22, the version CI uses.

```bash
npm run build        # one-off build into dist/ (wipes dist/ first)
npm run watch        # rebuild on change
npm run typecheck    # tsc --noEmit (there is no linter)
npm test             # vitest run (all tests)
npx vitest run src/storage/index.test.ts   # single file
npx vitest run -t "partial test name"      # single test by name
```

CI (`.github/workflows/ci.yml`) runs typecheck, then test, then build. To try the extension, load the repo root as an unpacked extension in `chrome://extensions`; `manifest.json` points into `dist/`. `dist/` is not tracked.

**Testing notes:** tests default to the node environment. React component tests opt in to jsdom with a `/** @vitest-environment jsdom */` pragma at the top of the file. Storage tests `import "fake-indexeddb/auto"` and use a fresh `IDBFactory` per test. Vitest runs with `silent: "passed-only"`, so console output appears only for failing tests.

## Architecture

### Two execution contexts, one message vocabulary

- **Service worker** (`src/background/serviceWorker.ts`): registers the context menus. On a click it forwards `CAPTURE_SELECTION` / `CAPTURE_LINK` to the tab. It also receives `AUTO_BACKUP_SNAPSHOT` messages and writes them to a 5-slot ring buffer in `chrome.storage.local` (`autoBackupWriter.ts`). It has no DOM access and no IndexedDB access.
- **Content script** (`src/content/bootstrap.ts`, the only content entry point): injects `floatingShell.html` and the CSS, which are web-accessible resources. It starts the mount manager and routes capture messages to `src/capture/captureHandler.ts`.
- All message types live in `src/background/messages.ts`.

### Storage lives on the chatgpt.com origin

The workspace data is IndexedDB `aiw_db` on the **chatgpt.com page origin**, not the extension origin. Auto-backups are the exception: they live in the extension's `chrome.storage.local`, so they survive the site's data being cleared. Supporting another host site would give that site a separate, empty database. Keep this in mind for any multi-site work.

Storage is layered **facade → repo → idb**:
- `src/storage/index.ts` is the public API. It owns validation and domain rules, such as cascading deletes and `getOrCreateProjectByName` for the Inbox. As its last step, every successful mutation calls `notifyMutation()` (`mutationEvents.ts`).
- `src/storage/repo/*` are thin IndexedDB adapters with no business logic.
- `src/storage/idb/` holds the DB open logic, a declarative `IDB_SCHEMA` with `DB_VERSION`, and `applyMigrations`. Migrations do a reconcile pass that creates missing stores and indexes, plus a data migration per version step. Schema changes mean bumping `DB_VERSION` and adding tests in `migrations.test.ts`.

UI code imports only the facade (`src/storage`), never the repos.

### UI layering

`Storage → Controllers → Runtime State → Renderers (React) → DOM`

- `src/ui/core/mountManager.ts` keeps one live mount per document. A MutationObserver re-mounts the UI when ChatGPT's SPA navigation detaches the root. Every re-mount must call the previous controller's `destroy()` first, because document-level listeners survive root removal and would otherwise stack.
- `src/ui/core/floatingController.ts` is the **composition root**. It builds the object graph (feature controllers, event bindings), owns `renderUi()` and the single React root, and holds the cross-feature glue such as `resolveProjectName`, `openProject`, `reloadAfterImport` and the row-menu coordinator. Dependency injection happens only here.
- `src/ui/core/ReactPanelHost.tsx` is the single React tree. It routes `activePanel` to the Projects, Items, Search or Backup panel.
- Each `src/ui/features/<feature>/` folder holds the following:
  - `*Controller.ts`: async workflow orchestration. No DOM access.
  - `*State.ts`, `*DraftState.ts`, `*MenuState.ts`, `*RenameState.ts`: module-level runtime state with getters and setters.
  - `*Panel.tsx`: the React view.
- Shared selection state (selected project and item) is in `src/ui/core/sessionState.ts`. It is session-only by design.

Rules the code enforces through structure:
- Anything that must survive a re-render, including half-typed input, belongs in a state module, not in the DOM or in local React state that a re-render could reset. The DOM is a disposable projection.
- **Features don't import sibling features' state.** For example, items must not import `projectsState`. Cross-feature data is passed in as props or callbacks from `floatingController`/`renderUi`. `captureHandler` is the deliberate exception, because it reads selection state and project state to pick the target project.
- After an external change such as a capture, the UI syncs by reloading state and then dispatching the `aiw:projects-updated` document event.

### Auto-backup pipeline

The pieces are kept separate on purpose:
- `autoBackupPolicy.ts`: pure rules that decide *when* a backup is due. These are a 30s debounce, a cap of 20 mutations, and the pagehide event. There's no clock and no I/O.
- `autoBackupController.ts`: wires the policy to the mutation bus, the timers, pagehide and an **injected** transport, with no `chrome.*` calls, so tests need no stubs.
- `buildBackup.ts` and `parseBackup.ts`: the versioned `BackupDocument` format, whose types are in `src/models/backup.ts`.

Import and restore must first `await beforeImport()`, which takes an emergency snapshot. If that snapshot fails, the import is aborted.

## Conventions

- Most files open with a banner comment that lists the file's responsibility, what it must not do, and its data flow. Respect those boundaries, and update the banner when a file's role changes.
- Commits use Conventional Commits with scopes (`feat(items): …`, `refactor(ui): …`, `chore(release): …`).
- Releases: bump `version` in **both** `package.json` and `manifest.json`, and add a `CHANGELOG.md` entry (Keep a Changelog format). Pushing a `v*` tag makes `release.yml` build a loadable zip and attach it to a GitHub pre-release.
- `docs/SPEC.md` is the frozen original MVP spec and doesn't describe current behavior. Use the README and CHANGELOG instead.
