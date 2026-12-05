import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { dailyAccountRun, filterNew } from "../agent/lib/gtm.js";
import { TregClient } from "../src/adapters/treg.js";

describe("eve agent helpers", () => {
  it("bundled data matches the files in config/ and examples/", () => {
    expect(() => execFileSync("node", ["scripts/gen-agent-data.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  });

  it("filterNew keeps rows inside the lookback window", () => {
    const now = new Date("2026-12-05T08:00:00Z");
    const rows = [
      { name: "a", added_at: "2026-12-05" },
      { name: "b", added_at: "2026-12-01" },
      { name: "c", added_at: "" },
    ];
    const r = filterNew(rows, 1, now);
    expect(r.dateColumn).toBe("added_at");
    expect(r.rows.map((x) => x.name)).toEqual(["a"]);
  });

  it("filterNew treats every row as new when there is no date column", () => {
    const r = filterNew([{ name: "a" }, { name: "b" }], 1);
    expect(r.dateColumn).toBeUndefined();
    expect(r.rows).toHaveLength(2);
  });

  it("dailyAccountRun on the examples picks A and B tiers and skips enrichment without a token", async () => {
    const r = await dailyAccountRun({ treg: new TregClient({ token: "" }) });
    expect(r.accounts).toHaveLength(7);
    expect(r.accounts.every((a) => a.tier === "A" || a.tier === "B")).toBe(true);
    expect(r.accounts.every((a) => a.enrichment === "skipped" && typeof a.brief === "string")).toBe(true);
    expect(r.notes.join(" ")).toMatch(/TREG_TOKEN is not set/);
  });

  it("dailyAccountRun respects max_enrich", async () => {
    const r = await dailyAccountRun({ max_enrich: 2, treg: new TregClient({ token: "" }) });
    expect(r.accounts.map((a) => a.name)).toEqual(["Kestrel Sports Network (example)", "Brightwater TV (example)"]);
  });
});
