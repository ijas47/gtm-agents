import { defineTool } from "eve/tools";
import { z } from "zod";
import { collectSignals, teardownToMarkdown } from "../../src/core/teardown.js";

export default defineTool({
  description:
    "Collect public signals for a company (GitHub stars, npm downloads, open roles from Greenhouse, Ashby or Lever, pricing page) and write a teardown with a 30/60/90 plan. Every number links to its source.",
  inputSchema: z.object({
    name: z.string(),
    domain: z.string().optional(),
    github: z.array(z.string()).optional().describe('Repos as "owner/repo"'),
    npm: z.array(z.string()).optional(),
    jobs_ats: z.enum(["greenhouse", "ashby", "lever"]).optional(),
    jobs_board: z.string().optional(),
    pricing_url: z.string().url().optional(),
  }),
  async execute(a) {
    const signals = await collectSignals({
      name: a.name,
      domain: a.domain,
      github: a.github,
      npm: a.npm,
      jobs: a.jobs_ats ? { ats: a.jobs_ats, board: a.jobs_board } : undefined,
      pricing_url: a.pricing_url,
    });
    return { markdown: teardownToMarkdown(signals), not_collected: signals.skipped };
  },
});
