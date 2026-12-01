// src/compare/disagreement/buildMap.ts
// ------------------------------------------------------------
// DISAGREEMENT MAP, STEP 2: LINE UP AND CLASSIFY (v0.14) — pure
// ------------------------------------------------------------
//
// Responsibility:
// - line up the claims of two or three answers by what they are about
//   (same kind and unit, overlapping nearby words; names by name)
// - classify each lined-up topic: they AGREE (same value, numbers
//   within 5%), they DIFFER, or ONLY ONE answer said it
// - rank the differences (money first, then quantities; prominent
//   lines and big gaps first) for the "top differences" strip
//
// IMPORTANT:
// - computed on the user's computer, instantly, no AI call (design §5)
// - NO DOM, NO I/O
// ------------------------------------------------------------

import type { SiteId } from "../../models/site";
import { extractClaims, type Claim, type ClaimKind } from "./claims";

export type MapRowKind = "agree" | "differ" | "only";

export type MapRow = {
  kind: MapRowKind;
  claimKind: ClaimKind;
  /** A short name for the topic, from the answers' own words. */
  label: string;
  /** One claim per site that mentions it. */
  claims: Partial<Record<SiteId, Claim>>;
  /** Higher = shown first. */
  score: number;
};

export type DisagreementMap = {
  differ: MapRow[];
  only: MapRow[];
  agree: MapRow[];
  /** Topics found in at least two answers: few means "not much to compare". */
  comparable: number;
};

/** Below this, the page says there are few comparable facts. */
export const FEW_COMPARABLE = 2;

const SIMILAR = 0.25;
const TOLERANCE = 0.05;

function jaccard(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const set = new Set(a);
  const shared = b.filter((w) => set.has(w)).length;
  return shared / (a.length + b.length - shared);
}

const sameValue = (a: Claim, b: Claim): boolean => {
  if (typeof a.value === "string" || typeof b.value === "string") return a.value === b.value;
  if (a.kind === "year") return a.value === b.value;
  const big = Math.max(Math.abs(a.value), Math.abs(b.value));
  return big === 0 || Math.abs(a.value - b.value) / big <= TOLERANCE;
};

const FAR = 2.5;
const farApart = (a: Claim, b: Claim): boolean => {
  if (typeof a.value !== "number" || typeof b.value !== "number" || a.kind === "year") return false;
  const [lo, hi] = [Math.min(a.value, b.value), Math.max(a.value, b.value)];
  return lo > 0 && hi / lo > FAR;
};

type Group = { kind: ClaimKind; unit: string; claims: Partial<Record<SiteId, Claim>> };

const KIND_WEIGHT: Record<ClaimKind, number> = { money: 3, quantity: 2, year: 1, name: 0.5 };

/** The words the answers share for this topic, most shared first (at most 2). */
function label(group: Group): string {
  const claims = Object.values(group.claims) as Claim[];
  if (claims[0].kind === "name") return claims[0].raw;
  const count = new Map<string, number>();
  for (const c of claims) for (const w of c.near) count.set(w, (count.get(w) ?? 0) + 1);
  const order = claims[0].near;
  const words = [...count.keys()]
    .sort((a, b) => count.get(b)! - count.get(a)! || order.indexOf(a) - order.indexOf(b))
    .slice(0, 2);
  const text = words.join(", ") || claims[0].unit;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function pairScore(group: Group, claim: Claim): number {
  const members = Object.values(group.claims) as Claim[];
  if (claim.kind === "name") return members.some((c) => c.value === claim.value) ? 1 : 0;
  let score = Math.max(...members.map((c) => jaccard(c.near, claim.near)));
  // Equally good topics: the one with the same number is more likely
  // the same fact ("€41 for passes" twice).
  if (score >= SIMILAR && members.some((c) => sameValue(c, claim))) score += 0.15;
  // Far-apart amounts on similar words are usually different facts: a
  // 3-night total (€390) is not a per-night price (€120).
  if (members.some((c) => farApart(c, claim))) score -= 0.2;
  return score;
}

export function buildMap(answers: Partial<Record<SiteId, string>>): DisagreementMap {
  const sites = (Object.keys(answers) as SiteId[]).filter((s) => answers[s]?.trim());
  const groups: Group[] = [];

  for (const site of sites) {
    // The same fact twice in one answer counts once.
    const seen = new Set<string>();
    const claims = extractClaims(answers[site]!).filter((claim) => {
      const key = `${claim.kind}|${claim.unit}|${claim.value}|${claim.near.join(" ")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Every possible (claim, group) pairing, best first, so a weak early
    // match can't take the place of a better one later in the answer.
    const pairs: { claim: Claim; group: Group; score: number }[] = [];
    for (const claim of claims) {
      for (const group of groups) {
        if (group.kind !== claim.kind || group.unit !== claim.unit) continue;
        const score = pairScore(group, claim);
        if (score >= SIMILAR) pairs.push({ claim, group, score });
      }
    }
    pairs.sort((a, b) => b.score - a.score);
    const placed = new Set<Claim>();
    for (const { claim, group } of pairs) {
      if (placed.has(claim) || group.claims[site]) continue;
      group.claims[site] = claim;
      placed.add(claim);
    }
    for (const claim of claims) {
      if (!placed.has(claim)) groups.push({ kind: claim.kind, unit: claim.unit, claims: { [site]: claim } });
    }
  }

  const map: DisagreementMap = { differ: [], only: [], agree: [], comparable: 0 };
  for (const group of groups) {
    const present = Object.values(group.claims) as Claim[];
    const prominent = present.some((c) => c.prominent) ? 1 : 0;
    let kind: MapRowKind;
    let gap = 0;
    if (present.length === 1) kind = "only";
    else {
      map.comparable += 1;
      if (group.kind === "name") kind = "agree";
      else if (present.every((c) => sameValue(c, present[0]))) kind = "agree";
      else {
        kind = "differ";
        const values = present.map((c) => Number(c.value));
        const min = Math.min(...values);
        gap = min > 0 ? Math.min(1, Math.max(...values) / min - 1) : 1;
      }
    }
    // A name only one answer mentions is weak evidence of anything:
    // keep it, but below every number.
    const score = KIND_WEIGHT[group.kind] + prominent + gap;
    map[kind].push({ kind, claimKind: group.kind, label: label(group), claims: group.claims, score });
  }
  for (const list of [map.differ, map.only, map.agree]) list.sort((a, b) => b.score - a.score);
  return map;
}

/** Every highlight for one site's answer: the exact text and its row kind. */
export function highlightsFor(map: DisagreementMap, site: SiteId): { raw: string; kind: MapRowKind }[] {
  const out: { raw: string; kind: MapRowKind }[] = [];
  for (const row of [...map.differ, ...map.only, ...map.agree]) {
    const claim = row.claims[site];
    if (claim && !(row.kind === "agree" && row.claimKind === "name")) out.push({ raw: claim.raw, kind: row.kind });
  }
  return out;
}
