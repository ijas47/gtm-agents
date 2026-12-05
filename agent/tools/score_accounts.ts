import { defineTool } from "eve/tools";
import { z } from "zod";
import { scoresToMarkdown } from "../../src/core/scoring.js";
import { scoreFromSource } from "../lib/gtm.js";

export default defineTool({
  description:
    "Score and tier accounts with the segment scoring models. Give a CSV export of public market data as text or an https URL, or account objects, or use_example for the bundled fictional accounts. Returns a ranked table with the top drivers and missing data per account.",
  inputSchema: z.object({
    csv: z.string().optional().describe("CSV text. Columns are mapped by each model's columns block."),
    csv_url: z.string().url().optional().describe("https URL of a CSV export, such as a published sheet."),
    accounts: z.array(z.record(z.union([z.string(), z.number(), z.boolean()]))).optional(),
    use_example: z.boolean().optional(),
    models_yaml: z.array(z.string()).optional().describe("Extra scoring models as YAML text. They are tried before the bundled ones."),
    limit: z.number().int().positive().max(200).optional(),
  }),
  async execute(input, ctx) {
    const r = await scoreFromSource(input, ctx.abortSignal);
    const tiers: Record<string, number> = {};
    for (const s of r.scored) tiers[s.tier] = (tiers[s.tier] ?? 0) + 1;
    return {
      source: r.source,
      segments: r.models.map((m) => m.segment),
      tiers,
      unmatched: r.unmatched.length,
      table: scoresToMarkdown(r.scored, input.limit ?? 25),
    };
  },
});
