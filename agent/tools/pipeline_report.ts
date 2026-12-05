import { defineTool } from "eve/tools";
import { z } from "zod";
import { parseCsv } from "../../src/core/csv.js";
import { dealsFromRows, DEFAULT_PIPELINE, pipelineReport, pipelineToMarkdown } from "../../src/core/pipeline.js";
import { fetchText } from "../lib/gtm.js";
import { EXAMPLE_DEALS_CSV } from "../lib/bundled-data.generated.js";

export default defineTool({
  description:
    "Pipeline report from a CRM CSV export (deal, account, segment, stage, amount, created_at, last_activity_at, owner): stage totals, weighted value, stage conversion, segment split and deals that have gone quiet.",
  inputSchema: z.object({
    csv: z.string().optional(),
    csv_url: z.string().url().optional(),
    use_example: z.boolean().optional(),
    stale_days: z.number().int().positive().optional(),
  }),
  async execute({ csv, csv_url, use_example, stale_days }, ctx) {
    const text = csv ?? (csv_url && !use_example ? await fetchText(csv_url, ctx.abortSignal) : EXAMPLE_DEALS_CSV);
    const report = pipelineReport(dealsFromRows(parseCsv(text)), { ...DEFAULT_PIPELINE, staleDays: stale_days ?? DEFAULT_PIPELINE.staleDays });
    return { totals: report.totals, unknown_stages: report.unknownStages, markdown: pipelineToMarkdown(report) };
  },
});
