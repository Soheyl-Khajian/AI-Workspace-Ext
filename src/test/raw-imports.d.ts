// Vite/Vitest `?raw` imports: the file's contents as a string.
// Lets tests read repo files (e.g. manifest.json) without Node types.
declare module "*?raw" {
  const content: string;
  export default content;
}
