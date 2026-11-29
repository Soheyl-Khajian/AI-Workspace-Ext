// turndown-plugin-gfm ships no types. Only `gfm` (tables,
// strikethrough, task lists) is used.
declare module "turndown-plugin-gfm" {
  import type TurndownService from "turndown";
  export const gfm: TurndownService.Plugin;
}
