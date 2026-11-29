// src/ui/features/search/searchFilter.ts
// ------------------------------------------------------------
// SEARCH FILTER
// ------------------------------------------------------------
//
// Responsibility:
// - pure in-memory matching for workspace search: query + filters
//   in, grouped project/item matches out
//
// IMPORTANT:
// - matching is case-insensitive substring over USER-VISIBLE
//   text only: project name, item title, item content, and (v0.12)
//   the item's source title, which the result row SHOWS, so a match
//   is always explainable by looking at the result
// - filters (v0.12): by site (incl. "not from a chat") and by item
//   type. With a filter set, an empty query BROWSES: every item
//   that passes the filters. Projects have no site or type, so they
//   only appear for an unfiltered query.
// - empty query and no filters returns empty groups: no question,
//   no answer (the panel shows a placeholder instead)
// - pure module: NO DOM, NO storage, NO state imports — all
//   data arrives as parameters (this is what makes it testable)
// ------------------------------------------------------------

import type { Project } from "../../../models/project";
import type { Item, ItemType } from "../../../models/item";
import type { SiteId } from "../../../models/site";

export type SiteFilter = "any" | SiteId | "none";
export type TypeFilter = "all" | ItemType;

export type SearchFilters = { site: SiteFilter; type: TypeFilter };

export const NO_FILTERS: SearchFilters = { site: "any", type: "all" };

export type SearchResults = {
  projects: Project[];
  items: Item[];
};

export function hasActiveFilters(filters: SearchFilters): boolean {
  return filters.site !== "any" || filters.type !== "all";
}

function passesFilters(item: Item, filters: SearchFilters): boolean {
  if (filters.type !== "all" && item.type !== filters.type) return false;
  if (filters.site === "any") return true;
  if (filters.site === "none") return item.meta.site === undefined;
  return item.meta.site === filters.site;
}

export function filterWorkspace(
  query: string,
  projects: Project[],
  items: Item[],
  filters: SearchFilters = NO_FILTERS,
): SearchResults {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = hasActiveFilters(filters);

  if (normalizedQuery === "" && !filtered) {
    return { projects: [], items: [] };
  }

  const matches = (text: string | undefined) =>
    normalizedQuery === "" || (text ?? "").toLowerCase().includes(normalizedQuery);

  return {
    projects:
      filtered || normalizedQuery === ""
        ? []
        : projects.filter((project) => matches(project.name)),
    items: items.filter(
      (item) =>
        passesFilters(item, filters) &&
        (matches(item.title) ||
          matches(item.content) ||
          matches(item.meta.sourceTitle)),
    ),
  };
}
