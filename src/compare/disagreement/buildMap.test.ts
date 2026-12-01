// The disagreement map on hand-written answer sets (no browser needed).
import { describe, expect, it } from "vitest";
import { extractClaims, parseNumber, plainLines, stem } from "./claims";
import { buildMap, FEW_COMPARABLE, highlightsFor } from "./buildMap";

const CHATGPT = `## Lisbon in May: 3 days for two

**Where to stay:** Alfama, about €95 per night for a double room.

- Transport: a 24-hour pass is €6.80 each; budget €41 for two for three days.
- Food: around €60 per day for two.
- Day trip: Sintra by train, roughly €49 for two including entry.

**Total for two: about €555.**`;

const CLAUDE = `For two people over 3 days in Lisbon, I'd plan this:

| Item | Cost |
|---|---|
| Hotel in Baixa (per night) | €120 |
| Transport passes | €41 |
| Food per day | €70 |
| Sintra day trip | €49 |

That's roughly **€660 in total** for two. Book Pena Palace tickets ahead: May mornings sell out.`;

const GEMINI = `A realistic budget for two for 3 days in Lisbon:

1. Stay in Graça: about €110 per night.
2. Transport: €41 in passes for two.
3. Food: €60 a day.
4. Day trip to Cascais: €30 by train.

Total: about €590. The Lisboa Card is worth it if you visit 3 or more museums.`;

describe("claims", () => {
  it("reads money, quantities, years and names", () => {
    const claims = extractClaims("The tower was built in 1514. A ticket costs €8.50 and the visit takes 45 minutes in Belém.");
    expect(claims.find((c) => c.kind === "year")).toMatchObject({ value: 1514 });
    expect(claims.find((c) => c.kind === "money")).toMatchObject({ value: 8.5, unit: "EUR", raw: "€8.50" });
    expect(claims.find((c) => c.kind === "quantity")).toMatchObject({ value: 45, unit: "minute" });
    expect(claims.some((c) => c.kind === "name" && c.value === "belém")).toBe(true);
  });

  it("reads temperatures", () => {
    const map = buildMap({
      chatgpt: "September is best, with an average high of 25°C.",
      claude: "Visit in September: average highs around 24 °C.",
      gemini: "September, when the average temperature is 21 degrees Celsius.",
    });
    const temp = [...map.agree, ...map.differ].find((r) => r.claims.chatgpt?.unit === "°C");
    expect(temp?.claims.claude?.value).toBe(24);
    expect(map.differ.some((r) => r.claims.gemini?.value === 21)).toBe(true);
  });

  it("gives each fact in a sentence its own nearby words", () => {
    const [hotel, food] = extractClaims("Hotel about €95 per night, food around €60 per day.");
    // "hotel", "stay", "room"… are one topic: lodging.
    expect(hotel.near).toContain("lodging");
    expect(food.near).toContain("food");
    expect(food.near).not.toContain("lodging");
  });

  it("ignores code and reads table rows with their column names", () => {
    expect(extractClaims("```python\nprice = 95\n```")).toEqual([]);
    const lines = plainLines("| Item | Cost |\n|---|---|\n| Hotel | €120 |");
    expect(lines).toEqual([{ text: "Hotel ; cost €120", prominent: true }]);
  });

  it("parses numbers written different ways", () => {
    expect(parseNumber("1,234")).toBe(1234);
    expect(parseNumber("1.234")).toBe(1234);
    expect(parseNumber("6.80")).toBe(6.8);
    expect(parseNumber("6,80")).toBe(6.8);
    expect(stem("nights")).toBe("night");
    expect(stem("cities")).toBe("city");
  });
});

describe("buildMap on a trip budget", () => {
  const map = buildMap({ chatgpt: CHATGPT, claude: CLAUDE, gemini: GEMINI });
  const row = (list: typeof map.differ, word: string) => list.find((r) => r.label.toLowerCase().includes(word));

  it("lines up the same topic told in different words", () => {
    // ChatGPT: "Where to stay: Alfama, about €95 per night"; Claude: a
    // table row "Hotel in Baixa (per night) | €120"; Gemini: "Stay in Graça".
    const lodging = map.differ.find((r) => r.claims.chatgpt?.value === 95);
    expect(lodging?.claims.claude?.value).toBe(120);
    expect(lodging?.claims.gemini?.value).toBe(110);
    expect(lodging?.label.toLowerCase()).toContain("lodging");
  });

  it("finds where the three differ", () => {
    const total = row(map.differ, "total");
    expect(total?.claims.chatgpt?.value).toBe(555);
    expect(total?.claims.claude?.value).toBe(660);
    expect(total?.claims.gemini?.value).toBe(590);
    const food = row(map.differ, "food");
    expect(food && Object.keys(food.claims).sort()).toEqual(["chatgpt", "claude", "gemini"]);
  });

  it("finds what they agree on", () => {
    const transport = map.agree.find((r) => r.claimKind === "money" && r.claims.claude?.value === 41);
    expect(transport).toBeDefined();
    expect(transport!.claims.gemini?.value).toBe(41);
  });

  it("puts money differences first", () => {
    expect(map.differ[0].claimKind).toBe("money");
    expect(map.comparable).toBeGreaterThanOrEqual(FEW_COMPARABLE);
  });

  it("finds what only one said", () => {
    expect(map.only.some((r) => r.claimKind === "name" && r.claims.gemini?.value === "lisboa card")).toBe(true);
    expect(map.only.some((r) => r.claimKind === "name" && r.claims.claude?.value === "pena palace")).toBe(true);
  });

  it("gives each answer its highlights", () => {
    const marks = highlightsFor(map, "claude");
    expect(marks).toContainEqual({ raw: "€660", kind: "differ" });
    expect(marks).toContainEqual({ raw: "€41", kind: "agree" });
  });
});

describe("buildMap keeps per-item prices apart from totals", () => {
  it("doesn't pair a 3-night hotel total with a per-night price", () => {
    const map = buildMap({
      chatgpt: "- Hotel per night: €120\n- Total for 3 nights: €690",
      claude: "- Hotel: €130 per night (€390 for 3 nights)\n- Total: €790",
    });
    const perNight = map.differ.find((r) => r.claims.chatgpt?.value === 120);
    expect(perNight?.claims.claude?.value).toBe(130);
    const total = map.differ.find((r) => r.claims.chatgpt?.value === 690);
    expect(total?.claims.claude?.value).toBe(790);
  });
});

describe("buildMap on answers with little to compare", () => {
  it("says so for essays", () => {
    const map = buildMap({
      chatgpt: "Good writing is clear. Say one thing per sentence and cut what doesn't help.",
      claude: "Clarity matters most: know your point before you write, then remove anything that blurs it.",
    });
    expect(map.comparable).toBeLessThan(FEW_COMPARABLE);
    expect(map.differ).toEqual([]);
  });

  it("works with just two answers and skips empty ones", () => {
    const map = buildMap({ chatgpt: "It takes 3 hours by train.", claude: "The train takes about 4 hours.", gemini: "" });
    expect(map.differ).toHaveLength(1);
    expect(Object.keys(map.differ[0].claims).sort()).toEqual(["chatgpt", "claude"]);
  });
});
