import { notConfigured, safeJson, type AdapterResult, type CompanyProfile, type FetchLike, type Person } from "./types.js";

// Apollo REST API. Auth is the x-api-key header.
// People search (api_search) returns no emails; use enrichment for contact data.
// https://docs.apollo.io/reference/people-api-search

const BASE = "https://api.apollo.io/api/v1";

export class ApolloClient {
  readonly source = "apollo";
  private key?: string;
  private fetchImpl: FetchLike;

  constructor(opts: { apiKey?: string; fetch?: FetchLike } = {}) {
    this.key = opts.apiKey ?? process.env.APOLLO_API_KEY ?? undefined;
    this.fetchImpl = opts.fetch ?? ((u, i) => fetch(u, i));
  }

  get configured() {
    return Boolean(this.key);
  }

  private async req<T>(path: string, init: RequestInit): Promise<AdapterResult<T>> {
    if (!this.key) return notConfigured(this.source, "APOLLO_API_KEY");
    try {
      const res = await this.fetchImpl(BASE + path, {
        ...init,
        headers: { "content-type": "application/json", "cache-control": "no-cache", "x-api-key": this.key, ...(init.headers ?? {}) },
      });
      const json = await safeJson(res);
      if (!res.ok) return { ok: false, source: this.source, reason: "http_error", status: res.status, detail: JSON.stringify(json).slice(0, 400) };
      return { ok: true, source: this.source, data: json as T };
    } catch (e) {
      return { ok: false, source: this.source, reason: "network", detail: String(e) };
    }
  }

  async searchPeople(input: { domains?: string[]; titles?: string[]; seniorities?: string[]; locations?: string[]; perPage?: number }): Promise<AdapterResult<Person[]>> {
    const body = {
      q_organization_domains_list: input.domains,
      person_titles: input.titles,
      person_seniorities: input.seniorities,
      person_locations: input.locations,
      per_page: Math.min(input.perPage ?? 25, 100),
    };
    const r = await this.req<{ people?: Record<string, any>[] }>("/mixed_people/api_search", { method: "POST", body: JSON.stringify(body) });
    if (!r.ok) return r;
    return {
      ...r,
      data: (r.data.people ?? []).map((p) => ({
        full_name: p.name,
        first_name: p.first_name,
        last_name: p.last_name ?? p.last_name_obfuscated,
        title: p.title,
        company: p.organization?.name,
        company_domain: p.organization?.primary_domain,
        source: this.source,
      })),
    };
  }

  async enrichCompany(domain: string): Promise<AdapterResult<CompanyProfile>> {
    const r = await this.req<{ organization?: Record<string, any> }>(`/organizations/enrich?domain=${encodeURIComponent(domain)}`, { method: "GET" });
    if (!r.ok) return r;
    const o = r.data.organization ?? {};
    return {
      ...r,
      data: {
        name: o.name,
        domain: o.primary_domain ?? domain,
        description: o.short_description,
        industry: o.industry,
        employees: o.estimated_num_employees,
        location: [o.city, o.country].filter(Boolean).join(", ") || undefined,
        linkedin_url: o.linkedin_url,
        founded: o.founded_year,
      },
    };
  }
}
