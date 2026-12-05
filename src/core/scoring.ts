import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import type { Account, ColumnMap } from "./market-data.js";

// Segment-specific account scoring. Each segment has its own YAML model with
// weights you can argue about in a pull request instead of in a spreadsheet.

const Criterion = z.discriminatedUnion("type", [
  z.object({
    id: z.string(),
    type: z.literal("range"),
    field: z.string(),
    weight: z.number().positive(),
    min: z.number(),
    max: z.number(),
    invert: z.boolean().optional(),
  }),
  z.object({
    id: z.string(),
    type: z.literal("log_range"),
    field: z.string(),
    weight: z.number().positive(),
    min: z.number().positive(),
    max: z.number().positive(),
  }),
  z.object({
    id: z.string(),
    type: z.literal("match"),
    field: z.string(),
    weight: z.number().positive(),
    values: z.record(z.number().min(0).max(1)),
    default: z.number().min(0).max(1).optional(),
  }),
  z.object({
    id: z.string(),
    type: z.literal("in"),
    field: z.string(),
    weight: z.number().positive(),
    values: z.array(z.union([z.string(), z.number()])),
  }),
  z.object({
    id: z.string(),
    type: z.literal("boolean"),
    field: z.string(),
    weight: z.number().positive(),
    invert: z.boolean().optional(),
  }),
]);
export type Criterion = z.infer<typeof Criterion>;

const Rule = z.object({
  field: z.string(),
  lt: z.number().optional(),
  gt: z.number().optional(),
  equals: z.union([z.string(), z.number(), z.boolean()]).optional(),
  in: z.array(z.union([z.string(), z.number()])).optional(),
  reason: z.string().optional(),
});
type Rule = z.infer<typeof Rule>;

export const ScoringModel = z.object({
  segment: z.string(),
  description: z.string().optional(),
  columns: z.record(z.string()).optional(),
  match: Rule.optional(),
  tiers: z.record(z.number()).default({ A: 75, B: 55, C: 35 }),
  criteria: z.array(Criterion).min(1),
  disqualify: z.array(Rule).default([]),
});
export type ScoringModel = z.infer<typeof ScoringModel>;

export interface CriterionResult {
  id: string;
  field: string;
  weight: number;
  subscore: number; // 0..1
  points: number; // weight-normalised contribution to the 0..100 score
  value: unknown;
  missing: boolean;
}

export interface ScoredAccount {
  account: Account;
  segment: string;
  score: number;
  tier: string;
  disqualified: boolean;
  disqualifyReasons: string[];
  missingFields: string[];
  breakdown: CriterionResult[];
}

export function parseModel(source: string | object): ScoringModel {
  const raw = typeof source === "string" ? parseYaml(source) : source;
  const model = ScoringModel.parse(raw);
  const ids = new Set<string>();
  for (const c of model.criteria) {
    if (ids.has(c.id)) throw new Error(`Duplicate criterion id "${c.id}" in segment ${model.segment}`);
    ids.add(c.id);
    if ((c.type === "range" || c.type === "log_range") && c.max <= c.min) {
      throw new Error(`Criterion "${c.id}": max must be greater than min`);
    }
  }
  return model;
}

export function loadModel(path: string): ScoringModel {
  return parseModel(readFileSync(path, "utf8"));
}

export function loadModels(dir: string): ScoringModel[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
    .sort()
    .map((f) => loadModel(join(dir, f)));
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

function norm(v: unknown): string {
  return String(v).trim().toLowerCase();
}

export function scoreCriterion(c: Criterion, value: unknown): number {
  switch (c.type) {
    case "range": {
      if (typeof value !== "number") return 0;
      const s = clamp01((value - c.min) / (c.max - c.min));
      return c.invert ? 1 - s : s;
    }
    case "log_range": {
      if (typeof value !== "number" || value <= 0) return 0;
      return clamp01((Math.log10(value) - Math.log10(c.min)) / (Math.log10(c.max) - Math.log10(c.min)));
    }
    case "match": {
      const key = Object.keys(c.values).find((k) => norm(k) === norm(value));
      return key !== undefined ? c.values[key] : (c.default ?? 0);
    }
    case "in":
      return c.values.some((v) => norm(v) === norm(value)) ? 1 : 0;
    case "boolean": {
      const b = value === true || norm(value) === "true";
      return c.invert ? (b ? 0 : 1) : b ? 1 : 0;
    }
  }
}

function ruleHits(rule: Rule, account: Account): boolean {
  const v = account[rule.field];
  if (v === undefined) return false;
  if (rule.lt !== undefined && typeof v === "number" && v < rule.lt) return true;
  if (rule.gt !== undefined && typeof v === "number" && v > rule.gt) return true;
  if (rule.equals !== undefined && norm(v) === norm(rule.equals)) return true;
  if (rule.in && rule.in.some((x) => norm(x) === norm(v))) return true;
  return false;
}

export function inSegment(model: ScoringModel, account: Account): boolean {
  return model.match ? ruleHits(model.match, account) : true;
}

export function tierFor(score: number, tiers: Record<string, number>): string {
  const ordered = Object.entries(tiers).sort((a, b) => b[1] - a[1]);
  for (const [name, floor] of ordered) if (score >= floor) return name;
  return "D";
}

export function scoreAccount(model: ScoringModel, account: Account): ScoredAccount {
  const totalWeight = model.criteria.reduce((s, c) => s + c.weight, 0);
  const breakdown: CriterionResult[] = model.criteria.map((c) => {
    const value = account[c.field];
    const missing = value === undefined || value === "";
    const subscore = missing ? 0 : scoreCriterion(c, value);
    return {
      id: c.id,
      field: c.field,
      weight: c.weight,
      subscore: round(subscore, 3),
      points: round((subscore * c.weight * 100) / totalWeight, 2),
      value,
      missing,
    };
  });

  const disqualifyReasons = model.disqualify
    .filter((r) => ruleHits(r, account))
    .map((r) => r.reason ?? `${r.field} rule`);
  const disqualified = disqualifyReasons.length > 0;
  const score = disqualified ? 0 : round(breakdown.reduce((s, b) => s + b.points, 0), 1);

  return {
    account,
    segment: model.segment,
    score,
    tier: disqualified ? "DQ" : tierFor(score, model.tiers),
    disqualified,
    disqualifyReasons,
    missingFields: breakdown.filter((b) => b.missing).map((b) => b.field),
    breakdown,
  };
}

// Score every account against the first model whose `match` rule fits it.
// Accounts that fit no segment come back in `unmatched` so nothing disappears silently.
export function scoreAccounts(models: ScoringModel[], accounts: Account[]) {
  const scored: ScoredAccount[] = [];
  const unmatched: Account[] = [];
  for (const a of accounts) {
    const model = models.find((m) => inSegment(m, a));
    if (model) scored.push(scoreAccount(model, a));
    else unmatched.push(a);
  }
  scored.sort((x, y) => y.score - x.score);
  return { scored, unmatched };
}

export function columnsFor(models: ScoringModel[]): ColumnMap | undefined {
  const merged: ColumnMap = {};
  for (const m of models) Object.assign(merged, m.columns ?? {});
  return Object.keys(merged).length ? merged : undefined;
}

function round(n: number, dp: number) {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function scoresToMarkdown(scored: ScoredAccount[], limit = 25): string {
  const lines = [
    "| # | Account | Segment | Score | Tier | Top drivers | Missing data |",
    "|---|---|---|---|---|---|---|",
  ];
  scored.slice(0, limit).forEach((s, i) => {
    const drivers = [...s.breakdown]
      .sort((a, b) => b.points - a.points)
      .slice(0, 2)
      .filter((b) => b.points > 0)
      .map((b) => `${b.id} (+${b.points})`)
      .join(", ");
    const name = s.account.name ?? s.account.domain ?? "(unnamed)";
    const extra = s.disqualified ? `DQ: ${s.disqualifyReasons.join("; ")}` : drivers || "none";
    lines.push(
      `| ${i + 1} | ${name} | ${s.segment} | ${s.score} | ${s.tier} | ${extra} | ${s.missingFields.join(", ") || "-"} |`,
    );
  });
  return lines.join("\n");
}
