import { notConfigured, safeJson, type AdapterResult, type CompanyProfile, type FetchLike, type Person } from "./types.js";

// treg (https://treg.to) gives one token access to a catalog of data tools.
// We call its routed tools, which pick a provider per request, fall through on
// a miss and bill only the answer they return. Docs: https://treg.to/skill.md
//
// Routed tools used here:
//   treg.companies.enrich      {domain | name | website | linkedin_url}
//   treg.people.search         {company_domain, title} | {q} | {full_name}
//   treg.people.email.find     {domain, full_name} | {linkedin_url}
//   treg.people.email.verify   {email}
//   treg.companies.jobs        {ats, board} | {domain} | {name}
//   treg.web.extract           {url}
//
// Money: each call carries X-Treg-Route-Max-Cost, and the client keeps a
// running total from X-Treg-Cost-Micro so a loop stops before the run budget.

const BASE = "https://treg.to/call/";

export interface TregOptions {
  token?: string;
  maxCostPerCall?: number;
  maxRunUsd?: number;
  fetch?: FetchLike;
}

export class TregClient {
  readonly source = "treg";
  private token?: string;
  private maxCostPerCall: number;
  private maxRunUsd: number;
  private fetchImpl: FetchLike;
  spentUsd = 0;
  calls: { id: string; callId?: string; costUsd: number; servedBy?: string }[] = [];

  constructor(opts: TregOptions = {}) {
    this.token = opts.token ?? process.env.TREG_TOKEN ?? undefined;
    this.maxCostPerCall = opts.maxCostPerCall ?? Number(process.env.TREG_MAX_COST_PER_CALL ?? 0.1);
    this.maxRunUsd = opts.maxRunUsd ?? Number(process.env.TREG_MAX_RUN_USD ?? 2);
    this.fetchImpl = opts.fetch ?? ((u, i) => fetch(u, i));
  }

  get configured() {
    return Boolean(this.token);
  }

  async call<T = unknown>(endpointId: string, body: Record<string, unknown>, extraHeaders: Record<string, string> = {}): Promise<AdapterResult<T>> {
    if (!this.token) return notConfigured(this.source, "TREG_TOKEN");
    if (this.spentUsd >= this.maxRunUsd) {
      return { ok: false, source: this.source, reason: "budget", detail: `Run budget of $${this.maxRunUsd} reached ($${this.spentUsd.toFixed(4)} spent).` };
    }
    let res: Response;
    try {
      res = await this.fetchImpl(BASE + endpointId, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Treg-Token": this.token,
          "X-Treg-Route-Max-Cost": String(this.maxCostPerCall),
          ...extraHeaders,
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      return { ok: false, source: this.source, reason: "network", detail: String(e) };
    }
    const costUsd = Number(res.headers.get("x-treg-cost-micro") ?? 0) / 1e6;
    const callId = res.headers.get("x-treg-call-id") ?? undefined;
    const servedBy = res.headers.get("x-treg-served-by") ?? undefined;
    this.spentUsd += costUsd;
    this.calls.push({ id: endpointId, callId, costUsd, servedBy });

    const json = await safeJson(res);
    if (!res.ok) {
      const whose = res.headers.get("x-treg-error") ? "treg" : "provider";
      return { ok: false, source: this.source, reason: "http_error", status: res.status, detail: `${whose} answered ${res.status}: ${JSON.stringify(json).slice(0, 400)}` };
    }
    const empty = res.headers.get("x-treg-result-state") === "empty";
    return { ok: true, source: this.source, data: json as T, costUsd, meta: { callId, servedBy, empty } };
  }

  async enrichCompany(input: { domain?: string; name?: string }): Promise<AdapterResult<CompanyProfile>> {
    if (!input.domain && !input.name) return { ok: false, source: this.source, reason: "bad_input", detail: "Need a domain or a name." };
    const r = await this.call<{ output?: CompanyProfile }>("treg.companies.enrich", stripEmpty(input));
    if (!r.ok) return r;
    return { ...r, data: r.data.output ?? {} };
  }

  async searchPeople(input: { company_domain?: string; title?: string; q?: string; country?: string; limit?: number }): Promise<AdapterResult<Person[]>> {
    const r = await this.call<{ output?: { people?: Record<string, unknown>[] } }>("treg.people.search", stripEmpty(input));
    if (!r.ok) return r;
    const people = (r.data.output?.people ?? []).map((p) => toPerson(p, this.source));
    return { ...r, data: people };
  }

  // Found is not confirmed: we always ask treg to verify the hit in the same call.
  async findEmail(input: { domain?: string; full_name?: string; linkedin_url?: string }): Promise<AdapterResult<{ email?: string; verified: boolean; verdict?: string }>> {
    const r = await this.call<{ output?: { email?: string; verified?: boolean }; _treg?: { verification?: { verdict?: string } } }>(
      "treg.people.email.find",
      stripEmpty(input),
      { "X-Treg-Route-Verify": "true" },
    );
    if (!r.ok) return r;
    const verdict = r.data._treg?.verification?.verdict;
    return { ...r, data: { email: r.data.output?.email, verified: r.data.output?.verified === true || verdict === "valid", verdict } };
  }

  async verifyEmail(email: string) {
    return this.call<{ output?: { valid?: boolean; status?: string; score?: number } }>("treg.people.email.verify", { email });
  }

  async companyJobs(input: { domain?: string; name?: string; ats?: string; board?: string }) {
    return this.call<{ output?: { jobs?: Record<string, unknown>[]; count?: number } }>("treg.companies.jobs", stripEmpty(input));
  }

  async extractPage(url: string) {
    return this.call<{ output?: Record<string, unknown> }>("treg.web.extract", { url });
  }

  summary() {
    return { spentUsd: Number(this.spentUsd.toFixed(6)), calls: this.calls };
  }
}

function stripEmpty<T extends Record<string, unknown>>(o: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ""));
}

function toPerson(p: Record<string, unknown>, source: string): Person {
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined);
  return {
    full_name: s("full_name") ?? s("name"),
    first_name: s("first_name"),
    last_name: s("last_name"),
    title: s("title") ?? s("headline"),
    company: s("company") ?? s("company_name"),
    company_domain: s("company_domain") ?? s("domain"),
    linkedin_url: s("linkedin_url"),
    location: s("location"),
    email: s("email"),
    source,
  };
}
