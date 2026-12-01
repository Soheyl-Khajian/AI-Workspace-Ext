// src/compare/disagreement/claims.ts
// ------------------------------------------------------------
// DISAGREEMENT MAP, STEP 1: CLAIMS (v0.14) — pure
// ------------------------------------------------------------
//
// Responsibility:
// - turn one answer (Markdown) into the checkable facts it states:
//   amounts of money, numbers with units, years, and names, each with
//   its TOPIC (the content words around it) and the exact text it was
//   found as (for highlighting)
//
// IMPORTANT:
// - a heuristic, English-first; other languages still get numbers
//   and names. Code blocks are ignored (code isn't a claim).
// - NO DOM, NO I/O
// ------------------------------------------------------------

export type ClaimKind = "money" | "quantity" | "year" | "name";

export type Claim = {
  kind: ClaimKind;
  /** Comparable value: a number (money, quantity, year) or a lower-cased name. */
  value: number | string;
  /** money: the currency; quantity: the unit family ("day", "%", "km"…). */
  unit: string;
  /** The text exactly as written in the answer, for highlighting. */
  raw: string;
  /** Content words of the claim's sentence (or table row), stemmed. */
  topic: string[];
  /**
   * Content words NEAR the claim (a few before, fewer after), stemmed:
   * what lines it up with the other answers. "Hotel €95, food €60"
   * gives €95 "hotel" and €60 "food", not both "hotel food".
   */
  near: string[];
  /** The sentence it came from (plain text). */
  sentence: string;
  /** Was it in a heading, a table, or a line with "total"? (ranking) */
  prominent: boolean;
};

const STOP = new Set(
  (
    "a an the and or but if then than so of to in on at by for from with without about into over under per " +
    "is are was were be been being am do does did have has had will would can could should may might must " +
    "it its this that these those there here their they them you your we our i me my he she his her " +
    "as not no yes very more most less least much many some any all each every both either neither " +
    "also just only even still around about approximately roughly approx usually typically generally " +
    "which what who whom whose when where why how up down out off again further once one two three"
  ).split(" "),
);

/** A light stemmer: enough to match "nights"/"night", "hotels"/"hotel". */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/[’']s$/, "");
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith("es") && /(ch|sh|x|ss)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w;
}

/**
 * Words answers use for the same thing, folded to one. Small on purpose:
 * the everyday categories that answers with numbers are made of.
 */
const SAME: Record<string, string> = {
  hotel: "lodging", stay: "lodging", accommodation: "lodging", lodging: "lodging", room: "lodging",
  hostel: "lodging", airbnb: "lodging", apartment: "lodging",
  food: "food", meal: "food", eating: "food", dining: "food", restaurant: "food", groceries: "food",
  transport: "transport", transportation: "transport", transit: "transport", metro: "transport",
  pass: "transport", ticket: "ticket", fare: "transport",
  total: "total", overall: "total", altogether: "total", sum: "total",
  trip: "trip", excursion: "trip", outing: "trip",
  price: "cost", cost: "cost", fee: "cost", spend: "cost", budget: "cost",
  salary: "salary", wage: "salary", pay: "salary",
  population: "population", inhabitant: "population", resident: "population",
};

export function topicWords(text: string): string[] {
  const words = text.toLowerCase().match(/[a-zà-ÿ][a-zà-ÿ’'-]+/g) ?? [];
  return [
    ...new Set(
      words
        .filter((w) => w.length > 2 && !STOP.has(w))
        .map(stem)
        .map((w) => SAME[w] ?? w),
    ),
  ];
}

/** Markdown -> plain lines (sentences, list items, table rows), code removed. */
export function plainLines(markdown: string): { text: string; prominent: boolean }[] {
  const out: { text: string; prominent: boolean }[] = [];
  let inFence = false;
  let header: string[] = [];
  for (const rawLine of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*(```|~~~)/.test(rawLine)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !rawLine.trim()) {
      header = rawLine.trim() ? header : [];
      continue;
    }
    if (/^\s*\|?\s*:?-{2,}/.test(rawLine) && rawLine.includes("-")) continue; // table divider
    const heading = /^\s*#{1,6}\s/.test(rawLine);
    let line = rawLine
      .replace(/^\s*#{1,6}\s+/, "")
      .replace(/^\s*([-*+]|\d+[.)])\s+/, "")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\*\*|__/g, "")
      .replace(/(^|\s)[*_]([^*_]+)[*_]/g, "$1$2")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    const isRow = line.includes("|");
    if (isRow) {
      const cells = line.split("|").map((c) => c.trim()).filter(Boolean);
      if (!header.length) {
        header = cells;
        continue; // the header row names columns; rows carry the facts
      }
      // "Hotel ; cost €120": the row's label first, each value with its
      // column's name (lower-cased: a column name isn't a proper name).
      line = cells.map((c, i) => (header[i] && i > 0 ? `${header[i].toLowerCase()} ${c}` : c)).join(" ; ");
    } else header = [];
    for (const sentence of line.split(/(?<=[.!?])\s+(?=[A-Z0-9€$£])/)) {
      const text = sentence.trim();
      if (text) out.push({ text, prominent: heading || isRow || /\btotal\b/i.test(text) });
    }
  }
  return out;
}

const CURRENCY: Record<string, string> = {
  "€": "EUR", eur: "EUR", euro: "EUR", euros: "EUR",
  $: "USD", usd: "USD", dollar: "USD", dollars: "USD",
  "£": "GBP", gbp: "GBP", pound: "GBP", pounds: "GBP",
  "¥": "JPY", jpy: "JPY", yen: "JPY",
};

const UNIT: Record<string, string> = {
  "%": "%", percent: "%",
  km: "km", kilometer: "km", kilometers: "km", kilometre: "km", kilometres: "km",
  mile: "mile", miles: "mile", m: "m", meter: "m", meters: "m", metre: "m", metres: "m",
  kg: "kg", g: "g", gb: "gb", mb: "mb",
  minute: "minute", minutes: "minute", min: "minute", mins: "minute",
  hour: "hour", hours: "hour", hr: "hour", hrs: "hour", h: "hour",
  day: "day", days: "day", night: "night", nights: "night",
  week: "week", weeks: "week", month: "month", months: "month", year: "year", years: "year",
  people: "person", person: "person", persons: "person",
  million: "million", billion: "billion",
  "°c": "°C", "ºc": "°C", "°f": "°F", "ºf": "°F", celsius: "°C", fahrenheit: "°F",
};

const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };

export function parseNumber(text: string): number {
  // "1,234.5" and "1.234,5" and "1 234": keep the last separator as the decimal point
  // only when followed by 1–2 digits; otherwise separators group thousands.
  const t = text.replace(/\s/g, "");
  const m = t.match(/^(.*?)([.,])(\d{1,2})$/);
  if (m && !/[.,]\d{3}$/.test(t)) return Number(`${m[1].replace(/[.,]/g, "")}.${m[3]}`);
  return Number(t.replace(/[.,]/g, ""));
}

const NUM = String.raw`\d{1,3}(?:[,. ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;
const MONEY_BEFORE = new RegExp(String.raw`([€$£¥])\s?(${NUM})(?:\s?(k|bn|million|billion|thousand)\b)?`, "gi");
const MONEY_AFTER = new RegExp(String.raw`\b(${NUM})(?:\s?(k|million|billion|thousand))?\s?(€|eur|euros?|usd|dollars?|gbp|pounds?)\b`, "gi");
const QUANTITY = new RegExp(String.raw`\b(${NUM})\s?([°º][CF]\b|degrees?\s+(?:celsius|fahrenheit)|%|percent|km|kilomet(?:er|re)s?|miles?|kg|gb|mb|minutes?|mins?|hours?|hrs?|days?|nights?|weeks?|months?|years?|people|persons?|million|billion)(?![a-z])`, "gi");
const YEAR = /\b(1[5-9]\d{2}|20\d{2})\b/g;
const NAME = /(?:^|[\s(“"'])((?:[A-Z][\p{L}’'-]+|[A-Z]{2,})(?:\s(?:(?:de|da|do|dos|das|of|the|von|van|la|le)\s)?(?:[A-Z][\p{L}’'-]+|[A-Z]{2,}|\d{1,3}\b))*)/gu;
const NAME_SKIP = new Set(
  "The A An In On At For From With And But Or If When While This That These Those It Its Yes No Here There Day Night Total Note Tip Option Budget Summary Overall Also However Morning Afternoon Evening Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December".split(
    " ",
  ),
);

export function extractClaims(markdown: string): Claim[] {
  const claims: Claim[] = [];
  for (const { text: sentence, prominent } of plainLines(markdown)) {
    const topic = topicWords(sentence);
    const taken: [number, number][] = [];
    const free = (start: number, end: number) => taken.every(([s, e]) => end <= s || start >= e);
    const add = (kind: ClaimKind, value: number | string, unit: string, raw: string, start: number) => {
      const end = start + raw.length;
      if (!free(start, end)) return;
      taken.push([start, end]);
      // Before the claim, back to the previous number, "," or ";" (another
      // fact's territory), then a little after it.
      const beforeText = sentence.slice(0, start).split(/[;,]|\d/).pop() ?? "";
      const afterText = sentence.slice(end).split(/[;,.:]|\d/)[0] ?? "";
      // What the whole line is about also counts: a table row's label
      // ("Hotel in Baixa ; cost €120") or a lead-in ("Transport: …").
      const lead = sentence.includes(" ; ")
        ? sentence.split(" ; ")[0]
        : (sentence.match(/^([^:]{2,40}):/)?.[1] ?? "");
      const near = [
        ...new Set([
          ...topicWords(lead),
          ...topicWords(beforeText).slice(-6),
          ...topicWords(afterText).slice(0, 3),
        ]),
      ];
      claims.push({ kind, value, unit, raw, topic, near: near.length ? near : topic, sentence, prominent });
    };

    for (const m of sentence.matchAll(MONEY_BEFORE)) {
      add("money", parseNumber(m[2]) * (SCALE[(m[3] ?? "").toLowerCase()] ?? 1), CURRENCY[m[1]], m[0], m.index ?? 0);
    }
    for (const m of sentence.matchAll(MONEY_AFTER)) {
      add("money", parseNumber(m[1]) * (SCALE[(m[2] ?? "").toLowerCase()] ?? 1), CURRENCY[m[3].toLowerCase()] ?? "?", m[0], m.index ?? 0);
    }
    for (const m of sentence.matchAll(QUANTITY)) {
      const unit = m[2].toLowerCase().replace(/^degrees?\s+/, "");
      add("quantity", parseNumber(m[1]), UNIT[unit] ?? unit, m[0], m.index ?? 0);
    }
    for (const m of sentence.matchAll(YEAR)) add("year", Number(m[1]), "year", m[0], m.index ?? 0);
    for (const m of sentence.matchAll(NAME)) {
      let name = m[1].trim();
      let start = (m.index ?? 0) + m[0].indexOf(name);
      // A sentence's first word is capitalised anyway ("Book Pena
      // Palace", "The Lisboa Card"): drop it, keep the rest if any.
      if (start === 0 || /;\s*$/.test(sentence.slice(0, start))) {
        const rest = name.match(/^\S+\s+(.*)$/)?.[1];
        if (!rest || !/^[A-Z]/.test(rest)) continue;
        start += name.length - rest.length;
        name = rest;
      }
      if (NAME_SKIP.has(name) || name.length < 3 || /[’']\w{1,2}$/.test(name)) continue;
      add("name", name.toLowerCase(), "name", name, start);
    }
  }
  return claims;
}
