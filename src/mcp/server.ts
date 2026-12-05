#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { adapterStatus, ClayClient, enrichCompanyAnySource, findPeopleAnySource, TregClient } from "../adapters/index.js";
import { lintCopy, formatIssues } from "../core/lint.js";
import { checkDraft, draftBrief, loadMessaging } from "../core/messaging.js";
import { runPipeline, runPlan, runScoring, runTeardown, runTriage } from "../workflows.js";
import { loadDotEnv } from "../paths.js";

loadDotEnv();

const server = new McpServer({ name: "gtm-agents", version: "0.1.0" });

const text = (s: string, data?: unknown) => ({
  content: [{ type: "text" as const, text: data === undefined ? s : `${s}\n\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\`` }],
});
const fail = (s: string) => ({ content: [{ type: "text" as const, text: s }], isError: true });

async function guard<T>(fn: () => Promise<T> | T) {
  try {
    return await fn();
  } catch (e) {
    return fail(`Error: ${e instanceof Error ? e.message : String(e)}`) as T;
  }
}

server.registerTool(
  "gtm_status",
  { description: "Which data sources are configured (treg, Apollo, Clay, GitHub token). Call this first so you know what will be skipped." },
  async () => text("Configured sources:", adapterStatus()),
);

server.registerTool(
  "score_accounts",
  {
    description: "Score accounts with the segment models in config/scoring. Pass a CSV export of public market data, or accounts as JSON objects. Returns a ranked table with drivers and missing data.",
    inputSchema: {
      csv_path: z.string().optional().describe("Path to a CSV export. Columns are mapped by each model's `columns` block."),
      accounts: z.array(z.record(z.union([z.string(), z.number(), z.boolean()]))).optional(),
      models_dir: z.string().optional(),
      limit: z.number().int().positive().optional(),
      out_csv: z.string().optional(),
    },
  },
  async (a) => guard(() => {
    const r = runScoring({ csvPath: a.csv_path, accounts: a.accounts, modelsDir: a.models_dir, limit: a.limit, outCsv: a.out_csv });
    return text(r.markdown, { tiers: r.tiers, unmatched: r.unmatched, models: r.models });
  }),
);

server.registerTool(
  "lint_copy",
  {
    description: "Check outbound copy for em dashes, chatbot phrasing and length. ok=false means do not send. Optionally apply a segment's own avoid list and limits.",
    inputSchema: {
      text: z.string(),
      max_words: z.number().int().positive().optional(),
      messaging_file: z.string().optional(),
      segment: z.string().optional(),
    },
  },
  async (a) => guard(() => {
    let r;
    if (a.messaging_file && a.segment) {
      const seg = loadMessaging(a.messaging_file).find((s) => s.segment === a.segment);
      if (!seg) return fail(`Segment "${a.segment}" not found in ${a.messaging_file}`);
      r = checkDraft(a.text, seg);
    } else r = lintCopy(a.text, { maxWords: a.max_words });
    return text(`${r.ok ? "PASS" : "BLOCKED"} (${r.words} words)\n${formatIssues(r)}`, { ok: r.ok, issues: r.issues });
  }),
);

server.registerTool(
  "messaging_brief",
  {
    description: "Build a writing brief for one segment from a messaging YAML file, optionally for a specific account and observed signal. Write the draft from this brief, then run lint_copy.",
    inputSchema: { messaging_file: z.string(), segment: z.string(), account_name: z.string().optional(), signal: z.string().optional() },
  },
  async (a) => guard(() => {
    const seg = loadMessaging(a.messaging_file).find((s) => s.segment === a.segment);
    if (!seg) return fail(`Segment "${a.segment}" not found`);
    return text(draftBrief(seg, { name: a.account_name, signal: a.signal }));
  }),
);

server.registerTool(
  "gtm_plan",
  {
    description: "Render a GTM plan page (value prop, ICP, current solutions, pain, how we do better, positioning, messaging, channels, personas, journey) as Notion-ready Markdown from a YAML brief or a JSON object.",
    inputSchema: { brief_path: z.string().optional(), brief: z.record(z.unknown()).optional(), out_path: z.string().optional() },
  },
  async (a) => guard(() => {
    const r = runPlan({ briefPath: a.brief_path, brief: a.brief, outPath: a.out_path });
    return text(r.markdown, { todo_sections: r.todoSections, lint_ok: r.lint.ok, lint_issues: r.lint.issues.length });
  }),
);

server.registerTool(
  "company_teardown",
  {
    description: "Collect public signals for a company (GitHub stars, npm downloads, open roles from Greenhouse/Ashby/Lever or treg, pricing page) and write a teardown with a 30/60/90 plan.",
    inputSchema: {
      name: z.string(),
      domain: z.string().optional(),
      github: z.array(z.string()).optional().describe('Repos as "owner/repo"'),
      npm: z.array(z.string()).optional(),
      jobs_ats: z.enum(["greenhouse", "ashby", "lever"]).optional(),
      jobs_board: z.string().optional(),
      pricing_url: z.string().url().optional(),
      out_path: z.string().optional(),
    },
  },
  async (a) => guard(async () => {
    const r = await runTeardown({ name: a.name, domain: a.domain, github: a.github, npm: a.npm, jobs: a.jobs_ats ? { ats: a.jobs_ats, board: a.jobs_board } : undefined, pricing_url: a.pricing_url }, a.out_path);
    return text(r.markdown);
  }),
);

server.registerTool(
  "enrich_company",
  { description: "Enrich a company by domain. Tries treg first, then Apollo. Reports which sources were skipped and why.", inputSchema: { domain: z.string() } },
  async (a) => guard(async () => {
    const treg = new TregClient();
    const r = await enrichCompanyAnySource(a.domain, { treg, apollo: new (await import("../adapters/apollo.js")).ApolloClient() });
    return text(r.profile ? `Found via ${r.source}` : "No profile found", { ...r, treg_spend: treg.summary() });
  }),
);

server.registerTool(
  "find_people",
  {
    description: "Find people at a company by title. Uses treg people search, falls back to Apollo. Results are directory rows, not verified contacts.",
    inputSchema: { domain: z.string(), titles: z.array(z.string()).min(1) },
  },
  async (a) => guard(async () => {
    const r = await findPeopleAnySource({ domain: a.domain, titles: a.titles });
    return text(`${r.people.length} people`, r);
  }),
);

server.registerTool(
  "find_email",
  {
    description: "Find and verify a work email through treg (verification runs in the same call). Only send to verified=true.",
    inputSchema: { domain: z.string(), full_name: z.string() },
  },
  async (a) => guard(async () => {
    const treg = new TregClient();
    const r = await treg.findEmail({ domain: a.domain, full_name: a.full_name });
    return text(r.ok ? `email=${r.data.email ?? "none"} verified=${r.data.verified}` : `${r.reason}: ${r.detail}`, { result: r, spend: treg.summary() });
  }),
);

server.registerTool(
  "push_to_clay",
  { description: "Send rows to a Clay table through its webhook source (CLAY_WEBHOOK_URL).", inputSchema: { rows: z.array(z.record(z.unknown())).min(1) } },
  async (a) => guard(async () => {
    const r = await new ClayClient().pushRows(a.rows);
    return text(r.ok ? `Sent ${r.data.sent}, failed ${r.data.failed}` : `${r.reason}: ${r.detail}`, r);
  }),
);

server.registerTool(
  "triage_replies",
  {
    description: "Label replies (meeting, interested, referral, not now, unsubscribe, out of office, bounce and more) with the phrases that triggered each label and a next action.",
    inputSchema: {
      json_path: z.string().optional(),
      replies: z.array(z.object({ id: z.string(), from: z.string().optional(), subject: z.string().optional(), body: z.string() })).optional(),
    },
  },
  async (a) => guard(() => {
    const r = runTriage({ jsonPath: a.json_path, replies: a.replies });
    return text(r.markdown);
  }),
);

server.registerTool(
  "pipeline_report",
  {
    description: "Pipeline report from a CRM CSV export (deal, account, segment, stage, amount, created_at, last_activity_at, owner): stage totals, weighted value, stage conversion, segment split, stale deals.",
    inputSchema: { csv_path: z.string(), stale_days: z.number().int().positive().optional() },
  },
  async (a) => guard(() => text(runPipeline({ csvPath: a.csv_path, staleDays: a.stale_days }).markdown)),
);

const transport = new StdioServerTransport();
await server.connect(transport);
