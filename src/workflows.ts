import { readFileSync, writeFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { parseCsv, toCsv } from "./core/csv.js";
import { loadAccountsFromCsv, type Account } from "./core/market-data.js";
import { columnsFor, loadModels, scoreAccounts, scoresToMarkdown } from "./core/scoring.js";
import { generatePlan, loadPlanBrief, PlanBrief } from "./core/gtm-plan.js";
import { collectSignals, teardownToMarkdown, type TeardownInput } from "./core/teardown.js";
import { triageReplies, triageToMarkdown, type Reply } from "./core/replies.js";
import { dealsFromRows, DEFAULT_PIPELINE, pipelineReport, pipelineToMarkdown } from "./core/pipeline.js";
import { defaultModelsDir } from "./paths.js";

// Thin wrappers shared by the CLI and the MCP server, so both behave the same.

export function runScoring(opts: { csvPath?: string; accounts?: Account[]; modelsDir?: string; limit?: number; outCsv?: string }) {
  const models = loadModels(opts.modelsDir ?? defaultModelsDir());
  const accounts = opts.accounts ?? (opts.csvPath ? loadAccountsFromCsv(opts.csvPath, columnsFor(models)) : []);
  const { scored, unmatched } = scoreAccounts(models, accounts);
  if (opts.outCsv) {
    writeFileSync(
      opts.outCsv,
      toCsv(scored.map((s) => ({ name: s.account.name, domain: s.account.domain, segment: s.segment, score: s.score, tier: s.tier, missing: s.missingFields.join(" "), disqualified: s.disqualifyReasons.join("; ") }))),
    );
  }
  const tiers: Record<string, number> = {};
  for (const s of scored) tiers[s.tier] = (tiers[s.tier] ?? 0) + 1;
  return { markdown: scoresToMarkdown(scored, opts.limit ?? 25), tiers, scored, unmatched: unmatched.length, models: models.map((m) => m.segment) };
}

export function runPlan(opts: { briefPath?: string; brief?: unknown; outPath?: string }) {
  const brief = opts.briefPath ? loadPlanBrief(opts.briefPath) : PlanBrief.parse(opts.brief);
  const out = generatePlan(brief);
  if (opts.outPath) writeFileSync(opts.outPath, out.markdown);
  return out;
}

export async function runTeardown(input: TeardownInput | string, outPath?: string) {
  const parsed: TeardownInput = typeof input === "string" ? parseYaml(readFileSync(input, "utf8")) : input;
  const signals = await collectSignals(parsed);
  const markdown = teardownToMarkdown(signals);
  if (outPath) writeFileSync(outPath, markdown);
  return { markdown, signals };
}

export function runTriage(opts: { jsonPath?: string; replies?: Reply[] }) {
  const replies: Reply[] = opts.replies ?? JSON.parse(readFileSync(opts.jsonPath!, "utf8"));
  const out = triageReplies(replies);
  return { ...out, markdown: triageToMarkdown(out) };
}

export function runPipeline(opts: { csvPath: string; staleDays?: number; now?: Date }) {
  const deals = dealsFromRows(parseCsv(readFileSync(opts.csvPath, "utf8")));
  const report = pipelineReport(deals, { ...DEFAULT_PIPELINE, staleDays: opts.staleDays ?? DEFAULT_PIPELINE.staleDays }, opts.now);
  return { report, markdown: pipelineToMarkdown(report) };
}
