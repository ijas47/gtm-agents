import type { FetchLike } from "../adapters/types.js";
import { TregClient } from "../adapters/treg.js";

// Company teardown from public signals only: GitHub, npm, public job boards and
// the pricing page. Every number in the output links back to where it came from,
// and the plan is phrased as hypotheses to test, not conclusions.

export interface TeardownInput {
  name: string;
  domain?: string;
  github?: string[]; // "owner/repo"
  npm?: string[];
  jobs?: { ats?: "greenhouse" | "ashby" | "lever"; board?: string };
  pricing_url?: string;
}

export interface RepoSignal { repo: string; stars: number; forks: number; open_issues: number; pushed_at?: string; created_at?: string; url: string }
export interface NpmSignal { pkg: string; last_week: number; last_4w: number; prev_4w: number; growth_pct?: number; url: string }
export interface JobSignal { title: string; team: "gtm" | "engineering" | "other"; location?: string; url?: string }
export interface PricingSignal { url: string; price_points: string[]; has_free: boolean; has_enterprise: boolean; contact_sales: boolean; fetched_via: string }

export interface Signals {
  input: TeardownInput;
  collected_at: string;
  repos: RepoSignal[];
  npm: NpmSignal[];
  jobs: JobSignal[];
  jobs_source?: string;
  pricing?: PricingSignal;
  skipped: string[];
}

const GTM_RE = /\b(sales|account exec(utive)?|ae|sdr|bdr|business development|marketing|growth|devrel|developer relations|advocate|partnerships?|customer success|solutions? (engineer|architect)|revops|gtm|go-to-market|community)\b/i;
const ENG_RE = /\b(engineer|developer|sre|infrastructure|platform|backend|frontend|full[- ]?stack|ml|machine learning|research|data scientist)\b/i;

export function classifyJob(title: string): JobSignal["team"] {
  if (GTM_RE.test(title)) return "gtm";
  if (ENG_RE.test(title)) return "engineering";
  return "other";
}

export function parsePricing(html: string, url: string, via = "direct fetch"): PricingSignal {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const prices = Array.from(new Set(text.match(/[$\u20ac\u00a3]\s?\d{1,5}(?:[.,]\d{2})?(?:\s?\/\s?(?:mo|month|user|seat|yr|year))?/gi) ?? [])).slice(0, 12);
  return {
    url,
    price_points: prices,
    has_free: /\bfree( plan| tier| forever)?\b/i.test(text),
    has_enterprise: /\benterprise\b/i.test(text),
    contact_sales: /\b(contact|talk to) (sales|us)\b|\bbook a demo\b/i.test(text),
    fetched_via: via,
  };
}

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

export async function collectSignals(input: TeardownInput, opts: { fetch?: FetchLike; treg?: TregClient; now?: Date } = {}): Promise<Signals> {
  const f: FetchLike = opts.fetch ?? ((u, i) => fetch(u, i));
  const now = opts.now ?? new Date();
  const out: Signals = { input, collected_at: now.toISOString(), repos: [], npm: [], jobs: [], skipped: [] };
  const ghHeaders: Record<string, string> = { accept: "application/vnd.github+json", "user-agent": "gtm-agents" };
  if (process.env.GITHUB_TOKEN) ghHeaders.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  for (const repo of input.github ?? []) {
    try {
      const res = await f(`https://api.github.com/repos/${repo}`, { headers: ghHeaders });
      if (!res.ok) { out.skipped.push(`github ${repo}: HTTP ${res.status}`); continue; }
      const j: any = await res.json();
      out.repos.push({ repo, stars: j.stargazers_count, forks: j.forks_count, open_issues: j.open_issues_count, pushed_at: j.pushed_at, created_at: j.created_at, url: j.html_url });
    } catch (e) { out.skipped.push(`github ${repo}: ${String(e)}`); }
  }

  const day = 86_400_000;
  const end = new Date(now.getTime() - day);
  const mid = new Date(end.getTime() - 28 * day);
  const start = new Date(mid.getTime() - 28 * day);
  for (const pkg of input.npm ?? []) {
    try {
      const enc = pkg.startsWith("@") ? pkg.replace("/", "%2F") : pkg;
      const get = async (period: string) => {
        const r = await f(`https://api.npmjs.org/downloads/point/${period}/${enc}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return ((await r.json()) as any).downloads as number;
      };
      const last_week = await get("last-week");
      const last_4w = await get(`${isoDay(new Date(mid.getTime() + day))}:${isoDay(end)}`);
      const prev_4w = await get(`${isoDay(start)}:${isoDay(mid)}`);
      out.npm.push({ pkg, last_week, last_4w, prev_4w, growth_pct: prev_4w ? Math.round(((last_4w - prev_4w) / prev_4w) * 1000) / 10 : undefined, url: `https://www.npmjs.com/package/${pkg}` });
    } catch (e) { out.skipped.push(`npm ${pkg}: ${String(e)}`); }
  }

  const jb = input.jobs;
  if (jb?.ats && jb.board) {
    try {
      const url =
        jb.ats === "greenhouse" ? `https://boards-api.greenhouse.io/v1/boards/${jb.board}/jobs`
        : jb.ats === "ashby" ? `https://api.ashbyhq.com/posting-api/job-board/${jb.board}`
        : `https://api.lever.co/v0/postings/${jb.board}?mode=json`;
      const res = await f(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j: any = await res.json();
      const rows: any[] = jb.ats === "greenhouse" ? j.jobs : jb.ats === "ashby" ? j.jobs : j;
      out.jobs = rows.map((r) => ({
        title: String(r.title ?? r.text ?? "").trim(),
        team: classifyJob(r.title ?? r.text ?? ""),
        location: r.location?.name ?? r.location ?? r.categories?.location,
        url: r.absolute_url ?? r.jobUrl ?? r.hostedUrl,
      }));
      out.jobs_source = `${jb.ats} board "${jb.board}"`;
    } catch (e) { out.skipped.push(`jobs ${jb.ats}/${jb.board}: ${String(e)}`); }
  } else if (input.domain || input.name) {
    const treg = opts.treg ?? new TregClient();
    const r = await treg.companyJobs({ domain: input.domain, name: input.name });
    if (r.ok) {
      out.jobs = (r.data.output?.jobs ?? []).map((x: any) => ({ title: x.title, team: classifyJob(x.title ?? ""), location: x.location, url: x.url }));
      out.jobs_source = `treg.companies.jobs (${String(r.meta?.servedBy ?? "routed")})`;
    } else out.skipped.push(`jobs via treg: ${r.reason}: ${r.detail}`);
  }

  if (input.pricing_url) {
    try {
      const res = await f(input.pricing_url, { headers: { "user-agent": "Mozilla/5.0 gtm-agents teardown" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const p = parsePricing(await res.text(), input.pricing_url);
      if (p.price_points.length === 0) {
        // Probably rendered client-side. Try treg's extractor if configured.
        const treg = opts.treg ?? new TregClient();
        const r = await treg.extractPage(input.pricing_url);
        out.pricing = r.ok ? parsePricing(JSON.stringify(r.data.output ?? {}), input.pricing_url, "treg.web.extract") : p;
        if (!r.ok) out.skipped.push(`pricing render via treg: ${r.reason}`);
      } else out.pricing = p;
    } catch (e) { out.skipped.push(`pricing: ${String(e)}`); }
  }
  return out;
}

const fmt = (n: number) => n.toLocaleString("en-US");

export interface Observation { signal: string; reading: string }

export function observe(s: Signals): Observation[] {
  const obs: Observation[] = [];
  const stars = s.repos.reduce((a, r) => a + r.stars, 0);
  const weekly = s.npm.reduce((a, n) => a + n.last_week, 0);
  const gtmJobs = s.jobs.filter((j) => j.team === "gtm").length;
  const engJobs = s.jobs.filter((j) => j.team === "engineering").length;

  if (s.repos.length && s.npm.length) {
    const ratio = weekly / Math.max(stars, 1);
    obs.push(
      ratio < 0.5
        ? { signal: `${fmt(stars)} stars vs ${fmt(weekly)} weekly downloads`, reading: "Attention is ahead of usage. Activation from star to first install is the first thing to look at." }
        : { signal: `${fmt(stars)} stars vs ${fmt(weekly)} weekly downloads`, reading: "Usage is real relative to attention. The question is how much of it turns into accounts and revenue." },
    );
  }
  for (const n of s.npm) {
    if (n.growth_pct !== undefined) {
      obs.push({
        signal: `${n.pkg}: ${n.growth_pct > 0 ? "+" : ""}${n.growth_pct}% downloads, last 4 weeks vs the 4 before`,
        reading: n.growth_pct >= 15 ? "Growing. Find where new installs come from before changing anything." : n.growth_pct <= -10 ? "Shrinking. Check for a competitor launch, a breaking release or seasonality." : "Roughly flat.",
      });
    }
  }
  if (s.jobs_source) {
    obs.push({
      signal: `${s.jobs.length} open roles (${gtmJobs} GTM, ${engJobs} engineering) on ${s.jobs_source}`,
      reading: gtmJobs === 0 ? "No GTM hiring. Growth is product-led or founder-led today; the first GTM hire sets the motion." : gtmJobs >= 3 ? "Building a GTM team now. Process and tooling decisions are being made this quarter." : "Early GTM hiring. Likely moving from founder-led to a repeatable motion.",
    });
  }
  if (s.pricing) {
    const p = s.pricing;
    obs.push({
      signal: `Pricing page: ${p.price_points.length ? p.price_points.slice(0, 5).join(", ") : "no visible prices"}${p.has_free ? ", free tier" : ""}${p.has_enterprise ? ", enterprise tier" : ""}${p.contact_sales ? ", contact sales" : ""}`,
      reading: p.has_free && !p.contact_sales ? "Self-serve only. There may be an unworked sales-assist motion on top of existing usage." : p.contact_sales && !p.has_free ? "Sales-led. Top of funnel depends on outbound and content." : "Hybrid. The handoff from self-serve to sales is where deals leak.",
    });
  }
  return obs;
}

export function buildPlan(s: Signals) {
  const gtmJobs = s.jobs.filter((j) => j.team === "gtm").length;
  const selfServe = s.pricing ? s.pricing.has_free : s.npm.length > 0;
  const d30 = [
    "Talk to 15 users and 5 churned or stalled accounts; write down the exact words they use for the problem",
    "Map the funnel end to end: repo visit or site visit, install, first value, team use, paid. Mark where it is not measured",
    "Pull the account list behind current usage (company domains from signups or telemetry) and score it with the segment models",
  ];
  if (s.repos.length) d30.push("Read the last 100 GitHub issues and discussions for buying signals: company names, scale questions, security asks");
  const d60 = [
    "Pick two segments from the scoring and write one message per segment; lint every draft before it ships",
    selfServe ? "Launch a sales-assist play on the top-scored self-serve accounts: usage-triggered, founder or AE signed" : "Run a targeted outbound test to 100 top-scored accounts per segment with one clear offer",
    "Ship one piece of proof per segment that a buyer can check: a teardown, a benchmark with the method published, or a public demo",
  ];
  if (gtmJobs === 0) d60.push("Write the first GTM hire scorecard from what the first 60 days showed");
  const d90 = [
    "Keep the channels that produced pipeline, cut the rest, and write down why",
    "Weekly pipeline report by segment and stage, with stale deals flagged",
    "Turn the messages and plays that worked into skills the team can run on its own",
  ];
  return { d30, d60, d90 };
}

export function teardownToMarkdown(s: Signals): string {
  const obs = observe(s);
  const plan = buildPlan(s);
  const L: string[] = [`# Teardown: ${s.input.name}`, `_Public signals collected ${s.collected_at.slice(0, 10)}. Readings are hypotheses to check, not conclusions._`, "## Signals"];
  const T: string[] = ["| Source | Metric | Value |", "|---|---|---|"];
  for (const r of s.repos) {
    T.push(`| [GitHub ${r.repo}](${r.url}) | Stars / forks / open issues | ${fmt(r.stars)} / ${fmt(r.forks)} / ${fmt(r.open_issues)} |`);
    if (r.pushed_at) T.push(`| [GitHub ${r.repo}](${r.url}) | Last push | ${r.pushed_at.slice(0, 10)} |`);
  }
  for (const n of s.npm) T.push(`| [npm ${n.pkg}](${n.url}) | Weekly downloads / last 4 weeks | ${fmt(n.last_week)} / ${fmt(n.last_4w)} |`);
  if (s.jobs_source) {
    const by = (t: string) => s.jobs.filter((j) => j.team === t).length;
    T.push(`| ${s.jobs_source} | Open roles: GTM / eng / other | ${by("gtm")} / ${by("engineering")} / ${by("other")} |`);
  }
  if (s.pricing) T.push(`| [Pricing](${s.pricing.url}) | Visible price points | ${s.pricing.price_points.join(", ") || "none"} |`);
  if (T.length === 2) T.push("| - | No signals collected | - |");
  L.push(T.join("\n"));

  const gtmRoles = s.jobs.filter((j) => j.team === "gtm");
  if (gtmRoles.length) {
    L.push("**Open GTM roles**", gtmRoles.slice(0, 15).map((j) => `- ${j.url ? `[${j.title}](${j.url})` : j.title}${j.location ? ` (${j.location})` : ""}`).join("\n"));
  }
  L.push("## What the signals suggest", obs.length ? obs.map((o) => `- **${o.signal}.** ${o.reading}`).join("\n") : "_Not enough signals for a reading._");
  L.push("## 30 / 60 / 90", "### First 30 days: learn", plan.d30.map((x) => `- [ ] ${x}`).join("\n"), "### Days 31 to 60: test", plan.d60.map((x) => `- [ ] ${x}`).join("\n"), "### Days 61 to 90: keep what works", plan.d90.map((x) => `- [ ] ${x}`).join("\n"));
  if (s.skipped.length) L.push("## Not collected", s.skipped.map((x) => `- ${x}`).join("\n"));
  return L.join("\n\n") + "\n";
}
