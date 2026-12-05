import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { ApolloClient, TregClient, enrichCompanyAnySource } from "../../src/adapters/index.js";

export default defineTool({
  description: "Enrich a company by domain. Tries treg first, then Apollo, and reports which sources were skipped and why. Paid per answer; capped by TREG_MAX_COST_PER_CALL and TREG_MAX_RUN_USD.",
  inputSchema: z.object({ domain: z.string().min(3) }),
  // Paid lookups ask once per session; the daily schedule uses its own budget caps instead.
  approval: { request: once(), prompt: ({ input }) => `Allow paid company lookups this session (first: ${input.domain})?` },
  async execute({ domain }) {
    const treg = new TregClient();
    const r = await enrichCompanyAnySource(domain, { treg, apollo: new ApolloClient() });
    return { ...r, treg_spend: treg.summary() };
  },
});
