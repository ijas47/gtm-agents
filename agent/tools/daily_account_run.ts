import { defineTool } from "eve/tools";
import { z } from "zod";
import { dailyAccountRun } from "../lib/gtm.js";

export default defineTool({
  description:
    "The deterministic half of the daily run: pull new accounts from ACCOUNTS_CSV_URL (or the bundled examples), score them, enrich the top A and B tier accounts through treg within the budget caps, and return a messaging brief per account. Draft from the briefs and lint every draft afterwards.",
  inputSchema: z.object({
    csv_url: z.string().url().optional(),
    lookback_days: z.number().int().positive().max(90).optional(),
    max_enrich: z.number().int().min(0).max(50).optional(),
  }),
  async execute(input, ctx) {
    return dailyAccountRun(input, ctx.abortSignal);
  },
});
