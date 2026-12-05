import { describe, expect, it } from "vitest";
import { generatePlan, PlanBrief } from "../src/core/gtm-plan.js";
import { classifyJob, collectSignals, parsePricing, teardownToMarkdown } from "../src/core/teardown.js";
import { TregClient } from "../src/adapters/treg.js";

describe("GTM plan", () => {
  it("renders every section and marks gaps as TODO", () => {
    const brief = PlanBrief.parse({ product: { name: "Example Product" }, value_prop: "Fewer manual steps for ops teams." });
    const { markdown, todoSections, lint } = generatePlan(brief);
    for (const h of ["Value proposition", "Ideal customer profile", "How customers solve it today", "What sucks", "How we do it better", "Positioning", "Messaging", "Channels", "Buyer personas", "Customer journey"]) {
      expect(markdown).toContain(h);
    }
    expect(todoSections).toBeGreaterThan(5);
    expect(lint.ok).toBe(true);
  });
});

describe("teardown", () => {
  it("classifies roles", () => {
    expect(classifyJob("Founding Account Executive")).toBe("gtm");
    expect(classifyJob("Developer Advocate")).toBe("gtm");
    expect(classifyJob("Senior Backend Engineer")).toBe("engineering");
    expect(classifyJob("Office Manager")).toBe("other");
  });

  it("reads a pricing page", () => {
    const p = parsePricing("<h2>Free</h2><p>$0</p><h2>Team</h2><p>$29 / user</p><a>Contact sales</a><p>Enterprise</p>", "https://example.com/pricing");
    expect(p.price_points).toContain("$29 / user");
    expect(p.has_free && p.has_enterprise && p.contact_sales).toBe(true);
  });

  it("collects from public APIs with an injected fetch and writes a plan", async () => {
    const fake = (async (url: string) => {
      if (url.includes("api.github.com")) return Response.json({ stargazers_count: 12000, forks_count: 800, open_issues_count: 90, html_url: "https://github.com/example/repo", pushed_at: "2026-11-30T00:00:00Z" });
      if (url.includes("last-week")) return Response.json({ downloads: 50000 });
      if (url.includes("api.npmjs.org")) return Response.json({ downloads: url.includes("2026-10") ? 150000 : 200000 });
      if (url.includes("greenhouse")) return Response.json({ jobs: [{ title: "Head of Growth" }, { title: "Staff Engineer" }] });
      return new Response("<p>Free</p><p>$49/mo</p>", { status: 200 });
    }) as unknown as typeof fetch;
    const s = await collectSignals(
      { name: "Example Co (fictional)", github: ["example/repo"], npm: ["example-pkg"], jobs: { ats: "greenhouse", board: "example" }, pricing_url: "https://example.com/pricing" },
      { fetch: fake, treg: new TregClient({ token: "" }), now: new Date("2026-12-01T00:00:00Z") },
    );
    expect(s.repos[0].stars).toBe(12000);
    expect(s.jobs.map((j) => j.team)).toEqual(["gtm", "engineering"]);
    const md = teardownToMarkdown(s);
    expect(md).toContain("30 / 60 / 90");
    expect(md).toContain("12,000");
    expect(s.skipped).toEqual([]);
  });
});
