// Glue between the eve tools and the shared code in src/. Tools run in the app
// runtime with no repo checkout, so inputs arrive as text, URLs or the bundled examples.
import { parse as parseYaml } from "yaml";
import { parseCsv, type Row } from "../../src/core/csv.js";
import { mapRow, type Account } from "../../src/core/market-data.js";
import { columnsFor, parseModel, scoreAccounts, type ScoringModel } from "../../src/core/scoring.js";
import { draftBrief, parseMessaging, type SegmentMessaging } from "../../src/core/messaging.js";
import { PlanBrief } from "../../src/core/gtm-plan.js";
import { TregClient } from "../../src/adapters/treg.js";
import { EXAMPLE_ACCOUNTS_CSV, EXAMPLE_MESSAGING_YAML, SCORING_MODELS_YAML } from "./bundled-data.generated.js";

const MAX_FETCH_BYTES = 5_000_000;

export async function fetchText(url: string, signal?: AbortSignal): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error("Only https URLs are accepted.");
  const res = await fetch(u, { signal, headers: { "user-agent": "gtm-agents" } });
  if (!res.ok) throw new Error(`Fetching ${u.host} failed with HTTP ${res.status}.`);
  const text = await res.text();
  if (text.length > MAX_FETCH_BYTES) throw new Error("The file is larger than 5 MB.");
  return text;
}

export function loadModels(extraYaml: string[] = []): ScoringModel[] {
  const bundled = Object.values(SCORING_MODELS_YAML);
  return [...extraYaml, ...bundled].map((y) => parseModel(y));
}

export function loadMessagingSegments(yamlText?: string): SegmentMessaging[] {
  return parseMessaging(yamlText ?? EXAMPLE_MESSAGING_YAML);
}

export function findSegment(segment: string, yamlText?: string): SegmentMessaging {
  const all = loadMessagingSegments(yamlText);
  const seg = all.find((s) => s.segment === segment);
  if (!seg) throw new Error(`Segment "${segment}" not found. Known segments: ${all.map((s) => s.segment).join(", ")}`);
  return seg;
}

export function parsePlanBrief(input: { brief?: unknown; brief_yaml?: string }): PlanBrief {
  return PlanBrief.parse(input.brief ?? parseYaml(input.brief_yaml ?? ""));
}

export interface AccountSource {
  csv?: string;
  csv_url?: string;
  accounts?: Account[];
  use_example?: boolean;
}

export async function loadAccountRows(src: AccountSource, signal?: AbortSignal): Promise<{ rows: Row[]; source: string }> {
  if (src.csv) return { rows: parseCsv(src.csv), source: "inline CSV" };
  if (src.csv_url) return { rows: parseCsv(await fetchText(src.csv_url, signal)), source: new URL(src.csv_url).host };
  if (src.use_example || !src.accounts) return { rows: parseCsv(EXAMPLE_ACCOUNTS_CSV), source: "bundled example accounts (fictional)" };
  return { rows: [], source: "accounts" };
}

export async function scoreFromSource(src: AccountSource & { models_yaml?: string[] }, signal?: AbortSignal) {
  const models = loadModels(src.models_yaml);
  let accounts: Account[];
  let source: string;
  if (src.accounts && !src.csv && !src.csv_url && !src.use_example) {
    accounts = src.accounts;
    source = "accounts passed in";
  } else {
    const loaded = await loadAccountRows(src, signal);
    accounts = loaded.rows.map((r) => mapRow(r, columnsFor(models)));
    source = loaded.source;
  }
  return { ...scoreAccounts(models, accounts), models, source };
}

const DATE_COLUMNS = ["added_at", "Added", "Date Added", "created_at", "Created"];

// "New" means added within the lookback window, when the export has a date column.
// Without one, every row counts as new and the result says so.
export function filterNew(rows: Row[], lookbackDays: number, now = new Date()) {
  const col = DATE_COLUMNS.find((c) => rows.some((r) => r[c]));
  if (!col) return { rows, dateColumn: undefined as string | undefined };
  const cutoff = now.getTime() - lookbackDays * 86_400_000;
  return { rows: rows.filter((r) => r[col] && new Date(r[col]).getTime() >= cutoff), dateColumn: col };
}

export interface DailyRunOptions {
  csv_url?: string;
  lookback_days?: number;
  max_enrich?: number;
  tiers?: string[];
  messaging_yaml?: string;
  treg?: TregClient;
  now?: Date;
}

export async function dailyAccountRun(opts: DailyRunOptions, signal?: AbortSignal) {
  const csvUrl = opts.csv_url ?? process.env.ACCOUNTS_CSV_URL ?? undefined;
  const lookback = opts.lookback_days ?? Number(process.env.ACCOUNTS_LOOKBACK_DAYS ?? 1);
  const maxEnrich = opts.max_enrich ?? Number(process.env.DAILY_MAX_ENRICH ?? 10);
  const tiers = opts.tiers ?? ["A", "B"];
  const notes: string[] = [];

  const loaded = await loadAccountRows(csvUrl ? { csv_url: csvUrl } : { use_example: true }, signal);
  if (!csvUrl) notes.push("ACCOUNTS_CSV_URL is not set, so this run used the bundled fictional example accounts.");
  const fresh = filterNew(loaded.rows, lookback, opts.now);
  if (!fresh.dateColumn) notes.push("The export has no date column (added_at), so every row was treated as new.");

  const models = loadModels();
  const { scored, unmatched } = scoreAccounts(models, fresh.rows.map((r) => mapRow(r, columnsFor(models))));
  const picked = scored.filter((s) => tiers.includes(s.tier)).slice(0, maxEnrich);

  const treg = opts.treg ?? new TregClient();
  if (!treg.configured) notes.push("TREG_TOKEN is not set, so accounts were not enriched.");
  const segments = loadMessagingSegments(opts.messaging_yaml ?? process.env.MESSAGING_YAML ?? undefined);

  const accounts = [];
  let budgetHit = false;
  for (const s of picked) {
    const domain = typeof s.account.domain === "string" ? s.account.domain : undefined;
    let profile: Record<string, unknown> | undefined;
    let enrichment = "skipped";
    if (treg.configured && domain && !budgetHit) {
      const r = await treg.enrichCompany({ domain });
      enrichment = r.ok ? (r.data.name ? "found" : "no match") : `${r.reason}: ${r.detail}`;
      if (r.ok) profile = { ...r.data };
      if (!r.ok && r.reason === "budget") {
        budgetHit = true;
        notes.push("Stopped enriching: treg run budget reached.");
      }
    }
    const seg = segments.find((m) => m.segment === s.segment);
    accounts.push({
      name: s.account.name ?? domain,
      domain,
      segment: s.segment,
      score: s.score,
      tier: s.tier,
      missing: s.missingFields,
      enrichment,
      profile,
      brief: seg ? draftBrief(seg, { name: String(s.account.name ?? domain ?? "") }) : undefined,
      brief_missing: seg ? undefined : `No messaging block for segment "${s.segment}"`,
    });
  }

  const tierCounts: Record<string, number> = {};
  for (const s of scored) tierCounts[s.tier] = (tierCounts[s.tier] ?? 0) + 1;
  return {
    source: loaded.source,
    rows_seen: loaded.rows.length,
    new_rows: fresh.rows.length,
    unmatched: unmatched.length,
    tiers: tierCounts,
    accounts,
    treg_spend: treg.summary(),
    notes,
  };
}
