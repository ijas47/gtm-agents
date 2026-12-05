import { describe, expect, it } from "vitest";
import { ApolloClient, ClayClient, TregClient, enrichCompanyAnySource } from "../src/adapters/index.js";

const fakeFetch = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  (async () => new Response(JSON.stringify(body), { status, headers })) as unknown as typeof fetch;

describe("adapters without keys", () => {
  it("return not_configured instead of throwing", async () => {
    const treg = new TregClient({ token: "" });
    const apollo = new ApolloClient({ apiKey: "" });
    const clay = new ClayClient({ webhookUrl: "" });
    const a = await treg.enrichCompany({ domain: "example.com" });
    const b = await apollo.enrichCompany("example.com");
    const c = await clay.pushRows([{ a: 1 }]);
    for (const r of [a, b, c]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe("not_configured");
    }
  });

  it("fallback reports every skipped source", async () => {
    const out = await enrichCompanyAnySource("example.com", {
      treg: new TregClient({ token: "" }),
      apollo: new ApolloClient({ apiKey: "" }),
    });
    expect(out.profile).toBeUndefined();
    expect(out.tried.map((t) => t.source)).toEqual(["treg", "apollo"]);
  });
});

describe("TregClient", () => {
  it("tracks cost from headers and maps the routed output", async () => {
    const treg = new TregClient({
      token: "placeholder",
      fetch: fakeFetch(200, { output: { name: "Example Co", domain: "example.com" } }, { "x-treg-cost-micro": "900", "x-treg-served-by": "someprovider" }),
    });
    const r = await treg.enrichCompany({ domain: "example.com" });
    expect(r.ok && r.data.name).toBe("Example Co");
    expect(treg.spentUsd).toBeCloseTo(0.0009);
  });

  it("stops once the run budget is spent", async () => {
    const treg = new TregClient({ token: "placeholder", maxRunUsd: 0.001, fetch: fakeFetch(200, { output: {} }, { "x-treg-cost-micro": "2000" }) });
    await treg.enrichCompany({ domain: "example.com" });
    const r = await treg.enrichCompany({ domain: "example.com" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("budget");
  });

  it("surfaces http errors with whose error it was", async () => {
    const treg = new TregClient({ token: "placeholder", fetch: fakeFetch(402, { error: "insufficient_balance" }, { "x-treg-error": "1" }) });
    const r = await treg.enrichCompany({ domain: "example.com" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.detail).toMatch(/^treg answered 402/);
  });
});
