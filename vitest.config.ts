// vitest.config.ts
// ------------------------------------------------------------
// VITEST CONFIG
// ------------------------------------------------------------
//
// silent: "passed-only" -- console output from PASSING tests is
// suppressed (e.g. the [IDB] open/upgrade logs that openDb.ts
// prints on every fresh per-test database). Output from FAILING
// tests still prints in full, which is exactly when those logs
// become diagnostics instead of noise.
//
// setupFiles: the storage client normally reaches the service worker
// by message; tests answer it in-process instead.

import { defineConfig } from "vitest/config";

export default defineConfig({
  // Same build-time constant esbuild defines (build.mjs).
  define: { __AIW_DEV__: "true" },
  test: {
    silent: "passed-only",
    // Storage calls go client -> in-process server in tests; see the file.
    setupFiles: ["src/test/storageTransport.setup.ts"],
  },
});
