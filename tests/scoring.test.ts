import { describe, expect, it } from "vitest";
import { join } from "node:path";
import {
  loadModels,
  parseModel,
  scoreAccount,
  scoreAccounts,
  scoreCriterion,
  tierFor,
} from "../src/core/scoring.js";
import { mapRow } from "../src/core/market-data.js";
import { parseCsv, parseNumber } from "../src/core/csv.js";

const model = parseModel(`
segment: test
match: { field: category, in: [video] }
tiers: { A: 70, B: 50, C: 30 }
criteria:
  - { id: scale, type: range, field: imps, min: 0, max: 100, weight: 50 }
  - { id: geo, type: in, field: country, values: [US, GB], weight: 30 }
  - { id: sales, type: boolean, field: sales_team, weight: 20 }
disqualify:
  - { field: employees, lt: 10, reason: too small }
`);

describe("scoreCriterion", () => {
  it("scales a range linearly and clamps", () => {
    const c = { id: "x", type: "range", field: "x", weight: 1, min: 0, max: 100 } as const;
    expect(scoreCriterion(c, 50)).toBe(0.5);
    expect(scoreCriterion(c, 500)).toBe(1);
    expect(scoreCriterion(c, -5)).toBe(0);
    expect(scoreCriterion({ ...c, invert: true }, 25)).toBe(0.75);
  });

  it("scales log ranges by order of magnitude", () => {
    const c = { id: "x", type: "log_range", field: "x", weight: 1, min: 10, max: 1000 } as const;
    expect(scoreCriterion(c, 100)).toBeCloseTo(0.5);
    expect(scoreCriterion(c, 0)).toBe(0);
  });

  it("matches values case-insensitively with a default", () => {
    const c = { id: "x", type: "match", field: "x", weight: 1, values: { "Series-A": 1 }, default: 0.2 } as const;
    expect(scoreCriterion(c, "series-a")).toBe(1);
    expect(scoreCriterion(c, "seed")).toBe(0.2);
  });

  it("handles inverted booleans", () => {
    const c = { id: "x", type: "boolean", field: "x", weight: 1, invert: true } as const;
    expect(scoreCriterion(c, false)).toBe(1);
    expect(scoreCriterion(c, true)).toBe(0);
  });
});

describe("scoreAccount", () => {
  it("weights criteria into a 0-100 score and a tier", () => {
    const r = scoreAccount(model, { category: "video", imps: 100, country: "us", sales_team: true, employees: 50 });
    expect(r.score).toBe(100);
    expect(r.tier).toBe("A");
    const half = scoreAccount(model, { category: "video", imps: 50, country: "FR", sales_team: true, employees: 50 });
    expect(half.score).toBe(45); // 25 + 0 + 20
    expect(half.tier).toBe("C");
  });

  it("reports missing fields instead of guessing", () => {
    const r = scoreAccount(model, { category: "video", imps: 100, employees: 50 });
    expect(r.missingFields).toEqual(["country", "sales_team"]);
    expect(r.score).toBe(50);
  });

  it("disqualifies with a reason", () => {
    const r = scoreAccount(model, { category: "video", imps: 100, country: "US", sales_team: true, employees: 3 });
    expect(r.disqualified).toBe(true);
    expect(r.tier).toBe("DQ");
    expect(r.score).toBe(0);
    expect(r.disqualifyReasons).toEqual(["too small"]);
  });
});

describe("scoreAccounts", () => {
  it("routes accounts to segments, sorts by score and keeps unmatched ones", () => {
    const { scored, unmatched } = scoreAccounts([model], [
      { name: "low", category: "video", imps: 10, employees: 50 },
      { name: "high", category: "video", imps: 90, country: "GB", employees: 50 },
      { name: "other", category: "retail" },
    ]);
    expect(scored.map((s) => s.account.name)).toEqual(["high", "low"]);
    expect(unmatched.map((u) => u.name)).toEqual(["other"]);
  });
});

describe("model validation", () => {
  it("rejects a range with max <= min", () => {
    expect(() =>
      parseModel({ segment: "bad", criteria: [{ id: "a", type: "range", field: "a", min: 5, max: 5, weight: 1 }] }),
    ).toThrow(/max must be greater/);
  });
  it("rejects duplicate criterion ids", () => {
    const c = { id: "a", type: "boolean", field: "a", weight: 1 };
    expect(() => parseModel({ segment: "bad", criteria: [c, c] })).toThrow(/Duplicate/);
  });
  it("loads every shipped example model", () => {
    const models = loadModels(join(__dirname, "..", "config", "scoring"));
    expect(models.length).toBeGreaterThanOrEqual(3);
  });
  it("picks tiers by floor", () => {
    expect(tierFor(71, { A: 70, B: 50 })).toBe("A");
    expect(tierFor(10, { A: 70, B: 50 })).toBe("D");
  });
});

describe("market data", () => {
  it("parses messy numbers", () => {
    expect(parseNumber("1.2M")).toBe(1_200_000);
    expect(parseNumber("3,400")).toBe(3400);
    expect(parseNumber("45%")).toBe(45);
    expect(parseNumber("n/a")).toBeUndefined();
  });
  it("maps export columns onto model fields", () => {
    const [row] = parseCsv('Company,Monthly Imps,Sales\n"Example, Inc",2.5M,yes\n');
    expect(mapRow(row, { name: "Company", imps: "Monthly Imps", sales_team: "Sales" })).toEqual({
      name: "Example, Inc",
      imps: 2_500_000,
      sales_team: true,
    });
  });
});
