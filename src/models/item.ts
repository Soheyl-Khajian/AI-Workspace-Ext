// src/models/item.ts
import type { SiteId } from "./site";

export const ITEM_TYPES = [
  "note",
  "snippet",
  "task",
  "link",
  "conversation",
] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export type ItemMeta = {
  /** Title of the page the item came from (for chats: the conversation title). */
  sourceTitle?: string;
  /** URL of the page the item came from (for chats: the conversation URL). */
  sourceUrl?: string;
  /** How the item was made. "message" | "code" | "conversation" since v0.10. */
  createdFrom:
    | "manual"
    | "selection"
    | "link"
    | "message"
    | "code"
    | "conversation";
  /** Which chat site it was saved from, when it came from one (v0.10). */
  site?: SiteId;
};

export type Item = {
  id: string;
  projectId: string;
  type: ItemType;
  title: string;
  content: string;
  createdAt: number;
  updatedAt?: number;
  meta: ItemMeta;
  /**
   * Pinned items (v0.11) are always in the project's context pack,
   * without being ticked. Absent means not pinned.
   */
  pinned?: boolean;
};
