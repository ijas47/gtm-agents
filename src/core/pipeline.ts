import { parseNumber, type Row } from "./csv.js";

// A plain pipeline report from a CRM export: what is open, where it sits,
// what it is worth weighted by stage, what has gone quiet.

export interface PipelineConfig {
  stages: string[]; // ordered, open stages first, then won, then lost
  won: string;
  lost: string;
  probabilities: Record<string, number>;
  staleDays: number;
}

export const DEFAULT_PIPELINE: PipelineConfig = {
  stages: ["lead", "contacted", "replied", "meeting", "proposal", "won", "lost"],
  won: "won",
  lost: "lost",
  probabilities: { lead: 0.02, contacted: 0.05, replied: 0.1, meeting: 0.2, proposal: 0.5, won: 1, lost: 0 },
  staleDays: 14,
};

export interface Deal {
  deal: string;
  account?: string;
  segment?: string;
  stage: string;
  amount: number;
  created_at?: string;
  last_activity_at?: string;
  owner?: string;
}

export function dealsFromRows(rows: Row[]): Deal[] {
  return rows.map((r) => ({
    deal: r.deal ?? r.name ?? r.Deal ?? "",
    account: r.account ?? r.Account,
    segment: r.segment ?? r.Segment ?? "unassigned",
    stage: (r.stage ?? r.Stage ?? "").toLowerCase().trim(),
    amount: parseNumber(r.amount ?? r.Amount) ?? 0,
    created_at: r.created_at || undefined,
    last_activity_at: r.last_activity_at || undefined,
    owner: r.owner || undefined,
  }));
}

export function pipelineReport(deals: Deal[], cfg: PipelineConfig = DEFAULT_PIPELINE, now = new Date()) {
  const unknownStages = Array.from(new Set(deals.map((d) => d.stage).filter((s) => !cfg.stages.includes(s))));
  const known = deals.filter((d) => cfg.stages.includes(d.stage));
  const open = known.filter((d) => d.stage !== cfg.won && d.stage !== cfg.lost);
  const openStages = cfg.stages.filter((s) => s !== cfg.won && s !== cfg.lost);

  const byStage = cfg.stages.map((stage) => {
    const ds = known.filter((d) => d.stage === stage);
    const amount = ds.reduce((a, d) => a + d.amount, 0);
    return { stage, count: ds.length, amount, weighted: Math.round(amount * (cfg.probabilities[stage] ?? 0)) };
  });

  // Share of deals that reached a stage and went on to reach the next one.
  // Lost deals do not record how far they got, so they only count at the first stage.
  const idx = (s: string) => (s === cfg.won ? openStages.length : openStages.indexOf(s));
  const conversion = openStages.slice(0, -1).map((stage, i) => {
    const reached = known.filter((d) => (d.stage === cfg.lost ? i === 0 : idx(d.stage) >= i)).length;
    const next = known.filter((d) => d.stage !== cfg.lost && idx(d.stage) >= i + 1).length;
    return { from: stage, to: openStages[i + 1], reached, advanced: next, rate: reached ? Math.round((next / reached) * 1000) / 10 : null };
  });

  const segments = Array.from(new Set(known.map((d) => d.segment ?? "unassigned")));
  const bySegment = segments.map((segment) => {
    const ds = open.filter((d) => d.segment === segment);
    return {
      segment,
      open: ds.length,
      amount: ds.reduce((a, d) => a + d.amount, 0),
      weighted: Math.round(ds.reduce((a, d) => a + d.amount * (cfg.probabilities[d.stage] ?? 0), 0)),
      won: known.filter((d) => d.segment === segment && d.stage === cfg.won).length,
      lost: known.filter((d) => d.segment === segment && d.stage === cfg.lost).length,
    };
  });

  const stale = open
    .map((d) => {
      const last = d.last_activity_at ?? d.created_at;
      const days = last ? Math.floor((now.getTime() - new Date(last).getTime()) / 86_400_000) : Infinity;
      return { ...d, days_quiet: days };
    })
    .filter((d) => d.days_quiet >= cfg.staleDays)
    .sort((a, b) => b.days_quiet - a.days_quiet);

  return {
    totals: {
      open: open.length,
      open_amount: open.reduce((a, d) => a + d.amount, 0),
      weighted: byStage.filter((s) => s.stage !== cfg.won).reduce((a, s) => a + s.weighted, 0),
      won_amount: byStage.find((s) => s.stage === cfg.won)?.amount ?? 0,
    },
    byStage,
    conversion,
    bySegment,
    stale,
    unknownStages,
  };
}

const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });

export function pipelineToMarkdown(r: ReturnType<typeof pipelineReport>, title = "Pipeline report"): string {
  const L = [
    `# ${title}`,
    `**Open:** ${r.totals.open} deals, ${money(r.totals.open_amount)} total, ${money(r.totals.weighted)} weighted. **Won:** ${money(r.totals.won_amount)}.`,
    "## By stage",
    "| Stage | Deals | Amount | Weighted |",
    "|---|---|---|---|",
    ...r.byStage.map((s) => `| ${s.stage} | ${s.count} | ${money(s.amount)} | ${money(s.weighted)} |`),
    "## Stage to stage",
    "| From | To | Reached | Moved on | Rate |",
    "|---|---|---|---|---|",
    ...r.conversion.map((c) => `| ${c.from} | ${c.to} | ${c.reached} | ${c.advanced} | ${c.rate === null ? "-" : c.rate + "%"} |`),
    "## By segment (open)",
    "| Segment | Open | Amount | Weighted | Won | Lost |",
    "|---|---|---|---|---|---|",
    ...r.bySegment.map((s) => `| ${s.segment} | ${s.open} | ${money(s.amount)} | ${money(s.weighted)} | ${s.won} | ${s.lost} |`),
    "## Gone quiet",
    r.stale.length ? r.stale.map((d) => `- [ ] **${d.deal}**${d.account ? ` (${d.account})` : ""}: ${d.stage}, ${Number.isFinite(d.days_quiet) ? `${d.days_quiet} days` : "no activity date"}${d.owner ? `, owner ${d.owner}` : ""}`).join("\n") : "Nothing stale.",
  ];
  if (r.unknownStages.length) L.push("## Check these stage names", `Not in the stage list, so left out: ${r.unknownStages.join(", ")}`);
  return L.join("\n\n").replace(/\n\n\|/g, "\n|") + "\n";
}
