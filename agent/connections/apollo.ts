import { defineOpenAPIConnection } from "eve/connections";
import { once } from "eve/tools/approval";

// Two Apollo REST operations described inline. The key goes in the x-api-key
// header from APOLLO_API_KEY and never reaches the model.
// People search costs no credits and returns no emails; organization enrichment uses credits.
const approveCreditsOnce = once();

export default defineOpenAPIConnection({
  description:
    "Apollo: search people by title, seniority, location and company domain (no emails returned), and enrich an organization by domain. Prefer find_people and enrich_company, which fall back across sources.",
  baseUrl: "https://api.apollo.io",
  headers: {
    "x-api-key": () => {
      const key = process.env.APOLLO_API_KEY;
      if (!key) throw new Error("APOLLO_API_KEY is not set, so the Apollo connection is unavailable.");
      return key;
    },
    "cache-control": "no-cache",
  },
  approval: (ctx) => (ctx.toolName === "apollo__enrichOrganization" ? approveCreditsOnce(ctx) : "not-applicable"),
  spec: {
    openapi: "3.0.3",
    info: { title: "Apollo (subset)", version: "1.0.0" },
    paths: {
      "/api/v1/mixed_people/api_search": {
        post: {
          operationId: "searchPeople",
          summary: "Find net-new people by title, seniority, location and employer domain. Returns no emails or phones.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    person_titles: { type: "array", items: { type: "string" } },
                    person_seniorities: { type: "array", items: { type: "string" } },
                    person_locations: { type: "array", items: { type: "string" } },
                    q_organization_domains_list: { type: "array", items: { type: "string" } },
                    per_page: { type: "integer", minimum: 1, maximum: 100 },
                    page: { type: "integer", minimum: 1 },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Matching people" } },
        },
      },
      "/api/v1/organizations/enrich": {
        get: {
          operationId: "enrichOrganization",
          summary: "Enrich one organization by its website domain. Uses Apollo credits.",
          parameters: [{ name: "domain", in: "query", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Organization profile" } },
        },
      },
    },
  },
});
