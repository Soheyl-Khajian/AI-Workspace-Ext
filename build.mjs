// ./build.mjs
// ------------------------------------------------------------
// BUILD CONFIG
//
// Responsibility:
// build orchestration
// esbuild config
// asset copying
// watch/build mode

import * as esbuild from "esbuild";
import fs from "fs";
import path from "path";

// Check if the --watch flag is used
const watch = process.argv.includes("--watch");

// --release: the build that ships (release.yml). Development-only
// code behind __AIW_DEV__ (e.g. the Alt+Shift+A adapter check) is
// compiled out of it entirely.
const release = process.argv.includes("--release");

// Set paths for input and output
const entryPoints = [
  "src/content/bootstrap.ts",
  "src/background/serviceWorker.ts",
  // v0.14: the Compare tab, an extension page (dist/compare/main.js).
  { in: "src/compare/main.tsx", out: "compare/main" },
];
const outdir = "dist";

// Clean previous output so dist/ contains exactly what THIS build
// produced — esbuild overwrites but never deletes stale files.
fs.rmSync(outdir, { recursive: true, force: true });

const ctx = await esbuild.context({
  entryPoints: entryPoints, // Specify entry files
  outdir: outdir, // Directory for compiled output
  bundle: true, // Bundle everything into one (or several) file(s)
  // Release builds are minified; development builds stay readable.
  minify: release,
  sourcemap: true, // Generate sourcemaps for debugging
  target: "chrome120", // Target the most recent Chrome (use latest version for future-proofing)
  format: "iife", // Immediately Invoked Function Expression (for the browser environment)
  loader: {
    ".ts": "ts", // Handle TypeScript syntax
    ".tsx": "tsx",
  },
  jsx: "automatic",
  define: {
    __AIW_DEV__: String(!release),
    // ALWAYS production React, in development builds too. Without this
    // esbuild bundles React's development build: ~5x more code in every
    // tab and slower renders. Our own dev tools are __AIW_DEV__, not this.
    "process.env.NODE_ENV": '"production"',
  },
  plugins: [],
});

if (watch) {
  await ctx.watch();
  console.log("Watching...");
} else {
  await ctx.rebuild();
  await ctx.dispose();
  console.log("Built.");
}

// Ensure that the ui folder exists in dist
const uiDestDir = path.resolve("dist/ui");
if (!fs.existsSync(uiDestDir)) {
  fs.mkdirSync(uiDestDir, { recursive: true }); // Create the folder if it doesn't exist
}

fs.copyFileSync(
  path.resolve("src/ui/core/floatingShell.html"),
  path.resolve(uiDestDir, "floatingShell.html"),
);

// CSS only: the styles folder also holds its guard test
// (styles.test.ts), which must never ship in the extension.
fs.cpSync(path.resolve("src/ui/styles"), path.resolve(uiDestDir), {
  recursive: true,
  filter: (source) =>
    fs.statSync(source).isDirectory() || source.endsWith(".css"),
});

// v0.14: the Compare tab's page (its styles come with src/ui/styles).
fs.copyFileSync(
  path.resolve("src/compare/compare.html"),
  path.resolve("dist/compare/compare.html"),
);

// The bundled UI font (v0.13) and its licence.
fs.cpSync(path.resolve("src/ui/fonts"), path.resolve(uiDestDir, "fonts"), {
  recursive: true,
});
