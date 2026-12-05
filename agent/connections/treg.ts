import { defineMcpClientConnection } from "eve/connections";
import { once } from "eve/tools/approval";

// treg's MCP server: one token reaches a catalog of data providers (company and
// people data, email find and verify, job boards, SERP, page extraction).
// Search and price lookups are free; `call` spends the team's prepaid balance,
// so a person approves it once per session.
const approveSpendOnce = once();

export default defineMcpClientConnection({
  url: "https://treg.to/mcp/",
  description:
    "treg data catalog. Use catalog_search to find a data tool by the job (for example 'work email' or 'company enrichment'), catalog_get to read its parameters and exact price, then call. Prefer the routed treg.* tools. Prefer the enrich_company, find_people and find_email tools for the common cases; use this connection for anything they do not cover.",
  auth: {
    principalType: "app",
    getToken: async () => {
      const token = process.env.TREG_TOKEN;
      if (!token) throw new Error("TREG_TOKEN is not set, so the treg connection is unavailable.");
      return { token };
    },
  },
  tools: { allow: ["catalog_search", "catalog_get", "call", "balance"] },
  approval: (ctx) => (ctx.toolName === "treg__call" ? approveSpendOnce(ctx) : "not-applicable"),
});
