import { ApolloClient } from "./apollo.js";
import { ClayClient } from "./clay.js";
import { TregClient } from "./treg.js";
import type { AdapterResult, CompanyProfile, Person } from "./types.js";

export { ApolloClient, ClayClient, TregClient };
export type { AdapterResult, CompanyProfile, Person };

export function adapterStatus() {
  return {
    treg: new TregClient().configured,
    apollo: new ApolloClient().configured,
    clay: new ClayClient().configured,
    github_token: Boolean(process.env.GITHUB_TOKEN),
  };
}

// Try sources in order and return the first hit, plus a log of what was skipped.
export async function enrichCompanyAnySource(domain: string, clients = { treg: new TregClient(), apollo: new ApolloClient() }) {
  const tried: { source: string; outcome: string }[] = [];
  for (const attempt of [() => clients.treg.enrichCompany({ domain }), () => clients.apollo.enrichCompany(domain)]) {
    const r: AdapterResult<CompanyProfile> = await attempt();
    if (r.ok && r.data.name) return { profile: r.data, source: r.source, tried: [...tried, { source: r.source, outcome: "hit" }] };
    tried.push({ source: r.source, outcome: r.ok ? "miss" : `${r.reason}: ${r.detail}` });
  }
  return { profile: undefined, source: undefined, tried };
}

export async function findPeopleAnySource(
  input: { domain: string; titles: string[] },
  clients = { treg: new TregClient(), apollo: new ApolloClient() },
): Promise<{ people: Person[]; tried: { source: string; outcome: string }[] }> {
  const tried: { source: string; outcome: string }[] = [];
  const people: Person[] = [];
  for (const title of input.titles) {
    const r = await clients.treg.searchPeople({ company_domain: input.domain, title });
    if (r.ok) people.push(...r.data);
    tried.push({ source: "treg", outcome: r.ok ? `${r.data.length} for "${title}"` : `${r.reason}: ${r.detail}` });
    if (!r.ok && r.reason === "not_configured") break;
  }
  if (people.length === 0) {
    const r = await clients.apollo.searchPeople({ domains: [input.domain], titles: input.titles });
    if (r.ok) people.push(...r.data);
    tried.push({ source: "apollo", outcome: r.ok ? `${r.data.length} found` : `${r.reason}: ${r.detail}` });
  }
  const seen = new Set<string>();
  const unique = people.filter((p) => {
    const k = (p.linkedin_url ?? `${p.full_name}|${p.company_domain}`).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { people: unique, tried };
}
