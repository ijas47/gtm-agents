#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { adapterStatus, enrichCompanyAnySource, findPeopleAnySource } from "./adapters/index.js";
import { autofixDashes, formatIssues, lintCopy } from "./core/lint.js";
import { runPipeline, runPlan, runScoring, runTeardown, runTriage } from "./workflows.js";
import { loadDotEnv } from "./paths.js";

loadDotEnv();

const HELP = `gtm: go-to-market workflows from the command line

  gtm status                         which data sources are configured
  gtm score <accounts.csv> [--models dir] [--out scored.csv] [--limit N]
  gtm lint <file|-> [--max-words N] [--fix]
  gtm plan <brief.yaml> [--out plan.md]
  gtm teardown <teardown.yaml> [--out teardown.md]
  gtm triage <replies.json>
  gtm pipeline <deals.csv> [--stale-days N]
  gtm enrich <domain>
  gtm people <domain> --titles "Head of Growth,VP Sales"
`;

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const [cmd, target, ...rest] = process.argv.slice(2);
  const args = [target, ...rest].filter((x): x is string => x !== undefined);
  switch (cmd) {
    case "status":
      console.log(JSON.stringify(adapterStatus(), null, 2));
      return;
    case "score": {
      const r = runScoring({ csvPath: target, modelsDir: flag(args, "models"), outCsv: flag(args, "out"), limit: Number(flag(args, "limit") ?? 25) });
      console.log(r.markdown);
      console.log(`\nTiers: ${JSON.stringify(r.tiers)}  Unmatched: ${r.unmatched}`);
      return;
    }
    case "lint": {
      const text = readFileSync(target === "-" || !target ? 0 : target, "utf8");
      if (args.includes("--fix")) {
        process.stdout.write(autofixDashes(text));
        return;
      }
      const maxWords = flag(args, "max-words");
      const r = lintCopy(text, { maxWords: maxWords ? Number(maxWords) : undefined });
      console.log(`${r.ok ? "PASS" : "BLOCKED"} (${r.words} words)\n${formatIssues(r)}`);
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    case "plan": {
      const r = runPlan({ briefPath: target, outPath: flag(args, "out") });
      if (!flag(args, "out")) console.log(r.markdown);
      console.error(`TODO sections: ${r.todoSections}. Lint: ${r.lint.ok ? "clean" : formatIssues(r.lint)}`);
      return;
    }
    case "teardown": {
      const r = await runTeardown(target, flag(args, "out"));
      if (!flag(args, "out")) console.log(r.markdown);
      return;
    }
    case "triage":
      console.log(runTriage({ jsonPath: target }).markdown);
      return;
    case "pipeline":
      console.log(runPipeline({ csvPath: target, staleDays: flag(args, "stale-days") ? Number(flag(args, "stale-days")) : undefined }).markdown);
      return;
    case "enrich":
      console.log(JSON.stringify(await enrichCompanyAnySource(target), null, 2));
      return;
    case "people": {
      const titles = (flag(args, "titles") ?? "").split(",").map((t) => t.trim()).filter(Boolean);
      console.log(JSON.stringify(await findPeopleAnySource({ domain: target, titles }), null, 2));
      return;
    }
    default:
      console.log(HELP);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
