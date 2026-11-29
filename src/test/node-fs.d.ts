// Minimal types for the two node:fs calls tests use to read repo files
// (the style guards). Deliberately NOT @types/node: Node's globals
// would leak into the browser code's type checking.
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
  export function readdirSync(path: URL, options: { recursive: true }): string[];
}
