# gtm-agents

The go-to-market work I do most often, written down as agent skills plus a small MCP server so an agent can run it with me.

It covers seven jobs:

1. **Account scoring.** Rank accounts from a public market-data export with a separate scoring model per segment. Weights live in YAML.
2. **List building.** Fill in company data, find people and verified emails through treg, Apollo or Clay. A source without a key is skipped, not a crash.
3. **Messaging per segment.** Draft from a short messaging file, then lint the copy. The lint blocks em dashes, chatbot phrasing and drafts that run long.
4. **GTM plan.** Turn a brief into a Notion-ready page: value prop, ICP, how customers solve it today, what is wrong with that, how we do it better, positioning, messaging, channels, buyer personas and the customer journey.
5. **Company teardown.** Pull public signals (GitHub stars, npm downloads, open roles, pricing page) and draft a 30/60/90 plan from them.
6. **Reply triage.** Sort campaign replies and say what to do with each.
7. **Pipeline report.** Stage totals, weighted value, stage conversion, segment split and deals that have gone quiet.

Everything in `examples/` is made up. There are no case studies or results in this repo.

## Install

You need Node 20.12 or newer.

```bash
git clone https://github.com/ijas47/gtm-agents.git
cd gtm-agents
npm install
npm run build
cp .env.example .env   # add only the keys you have
```

Check what is configured:

```bash
npx gtm status
```

### Use it from an agent

- **Claude Code:** open the folder. Skills are in `.claude/skills/` and the MCP server is in `.mcp.json`.
- **Cursor:** skills are in `.cursor/skills/` and the server is in `.cursor/mcp.json`.
- **Anything else that reads skill folders or speaks MCP:** run `npm run link-skills -- --target <your agent's skills folder>` and point its MCP config at `node /path/to/gtm-agents/dist/mcp/server.js`.

`AGENTS.md` tells the agent which skill fits which request and the rules that apply to all of them.

### Use it from the command line

```bash
npx gtm score examples/market-data/accounts.csv --out scored.csv
npx gtm lint draft.txt --max-words 110
npx gtm plan examples/gtm-plan-brief.yaml --out plan.md
npx gtm teardown my-company.yaml --out teardown.md
npx gtm triage examples/replies.json
npx gtm pipeline examples/deals.csv --stale-days 14
npx gtm enrich somecompany.com
npx gtm people somecompany.com --titles "Head of Growth,VP Sales"
```

## Data sources

| Source | Key | What it does here |
|---|---|---|
| [treg](https://treg.to) | `TREG_TOKEN` | Company enrichment, people search, email find with verification, job listings, page extraction. One token reaches many data providers; it routes each call to a provider and bills per answer from a prepaid balance. |
| Apollo | `APOLLO_API_KEY` | People search and organization enrichment. |
| Clay | `CLAY_WEBHOOK_URL` | Sends rows to a Clay table through its webhook source, so Clay's own enrichments run there. |
| GitHub, npm, Greenhouse, Ashby, Lever | none | Public APIs used by the teardown. `GITHUB_TOKEN` only raises the rate limit. |

treg calls carry a per-call price ceiling (`TREG_MAX_COST_PER_CALL`) and the client stops once a run has spent `TREG_MAX_RUN_USD`. Each result reports what it cost.

## How scoring works

Each file in `config/scoring/` describes one segment:

- `match` decides which accounts belong to it
- `columns` maps your export's column names to the fields the model reads
- `criteria` are weighted checks: `range`, `log_range` for counts that span orders of magnitude, `match`, `in` and `boolean`
- `disqualify` removes accounts outright and says why
- `tiers` sets the score floors for A, B and C

A blank field scores zero and is listed under missing data, so you can see when a tier rests on gaps. The three models that ship are examples for video publishers, ad networks and developer tools. Copy one and change it for your market.

The input is whatever public market data fits the segment: an ads.txt or sellers.json crawl, tech-install counts, a traffic or app-store ranking, a public dataset.

## The copy lint

`src/core/lint-rules.ts` holds the rules. Blocking rules fail the check; warnings are shown but pass. Each segment in a messaging file can add its own banned phrases and word limits. `npx gtm lint file --fix` only swaps dash punctuation for commas. Phrases need rewriting by a person or the agent.

## Run it as an eve agent

The same workflows also run as a hosted agent built on [eve](https://www.npmjs.com/package/eve) (version 1.9), Vercel's agent framework. It reuses the seven skills and the code in `src/`, so the CLI, the MCP server and the agent give the same answers.

What the agent has:

- `agent/instructions.md`: its role and rules.
- `agent/skills`: a link to `skills/`, so there is one copy of each skill.
- `agent/tools/`: 13 tools that wrap scoring, lint, messaging, plan, teardown, reply triage, pipeline, enrichment, the Clay push and the daily run. Tools take CSV or YAML as text, an https URL, or `use_example` for the bundled made-up data.
- `agent/connections/`: treg over MCP and two Apollo endpoints over OpenAPI, for lookups the tools don't cover.
- `agent/channels/`: the HTTP channel (used by the web chat and the eve terminal UI) and Slack.
- `agent/schedules/daily-prospecting.ts`: a daily run at 08:00. It pulls new rows from `ACCOUNTS_CSV_URL`, scores them, enriches the A and B tier accounts through treg, then asks the agent to draft one email per account from its segment brief and lint each draft until it passes. With Slack set up, the digest lands in `GTM_DIGEST_SLACK_CHANNEL`. Without Slack, the run scores and enriches only and writes a summary to the logs.
- `apps/web/`: a Next.js chat page for the agent.
- `evals/`: checks for the lint, the scoring, the approval step and the daily run.

### Approvals

Nothing goes out without a person saying yes.

- `push_to_clay` asks every time.
- Paid lookups (`enrich_company`, `find_people`, `find_email`, `treg__call`, `apollo__enrichOrganization`) ask once per session.
- An agent-wide rule also asks before any tool whose name says it sends, posts, creates, updates, deletes, pushes or uploads, including tools a connection adds later.
- The agent has no tool that sends email or messages to prospects. It writes drafts.
- One exception to asking: `daily_account_run` enriches without a prompt so the schedule can run unattended. It stops at `DAILY_MAX_ENRICH` accounts (default 10) and at the `TREG_MAX_RUN_USD` cap. Set `DAILY_MAX_ENRICH=0` to turn enrichment off.

In the web chat and Slack, the approval shows up as a prompt in the conversation. A run with nobody watching cannot approve anything, which is why the daily run works through a Slack thread.

### Run it locally

Needs Node 24 or newer.

```bash
npm install
cp .env.example .env.local     # fill in only what you use
npm run dev:eve                # the agent and the eve terminal UI
```

To use a real model locally, set `AI_GATEWAY_API_KEY` in `.env.local`, or link the project to Vercel (`npx eve link`) and the key comes from the project. Without either, run with the scripted test model, which calls a tool when you send `/tool <name> {json}` and never writes copy:

```bash
GTM_AGENTS_MOCK_MODEL=1 npx eve dev --no-ui
# in another terminal, using the port eve printed
curl -X POST http://127.0.0.1:<port>/eve/v1/session \
  -H 'content-type: application/json' \
  -d '{"message":"/tool score_accounts {\"use_example\":true}"}'
curl -X POST http://127.0.0.1:<port>/eve/v1/dev/schedules/daily-prospecting
```

`eve dev` never fires schedules on its own. The second call runs the daily schedule once.

For the web chat and the agent together, install the Vercel CLI and run `npm run dev:all` (it runs `vercel dev --local`). `npm run dev:web` starts only the page.

### Tests and evals

```bash
npm test                  # unit tests, including the agent helpers
npm run agent:typecheck   # agent and evals, plus a check that bundled data is current
npm run agent:eval        # evals with the scripted model, no key needed
npm run agent:eval:live   # evals tagged "live", which need a real model
```

The tools can't read repo files once deployed, so the scoring models and examples are bundled into `agent/lib/bundled-data.generated.ts`. After you change anything in `config/scoring/` or `examples/`, run `npm run agent:data`. A test fails if you forget.

### Deploy on Vercel

```bash
npx eve link --project gtm-agents --non-interactive      # add --team <slug> if you have more than one team
npx eve deploy --project gtm-agents --non-interactive --yes
```

A Git-connected Vercel project also deploys on push. `vercel.ts` builds the agent and the chat page as two services in one project. The daily schedule becomes a Vercel schedule named `eve.daily-prospecting`.

On Vercel the model goes through AI Gateway with the project's own credentials, so no model key is needed. Add the keys you use as project environment variables:

| Variable | What it does |
|---|---|
| `TREG_TOKEN` | treg lookups and the treg connection |
| `TREG_MAX_COST_PER_CALL`, `TREG_MAX_RUN_USD` | spend caps for treg |
| `APOLLO_API_KEY` | Apollo people search and organization enrichment |
| `CLAY_WEBHOOK_URL`, `CLAY_WEBHOOK_TOKEN` | the Clay table that `push_to_clay` writes to |
| `GITHUB_TOKEN` | optional, higher GitHub limits for teardowns |
| `ACCOUNTS_CSV_URL` | https CSV export the daily run reads (a published sheet works) |
| `ACCOUNTS_LOOKBACK_DAYS` | rows added in the last N days count as new, default 1. Needs an `added_at` column |
| `DAILY_MAX_ENRICH` | most accounts enriched per daily run, default 10 |
| `MESSAGING_YAML` | your messaging file as YAML text. Defaults to the example |
| `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET` | the Slack channel |
| `GTM_DIGEST_SLACK_CHANNEL` | Slack channel ID for the daily digest |
| `GTM_DAILY_TIMEZONE` | timezone for the 08:00 run, such as `Asia/Kolkata`. UTC if unset |
| `GTM_AGENTS_MODEL` | AI Gateway model ID, default `anthropic/claude-sonnet-5` |
| `GTM_AGENT_USER`, `GTM_AGENT_PASSWORD` | optional shared login for scripts calling the HTTP API |

For Slack, create the app yourself, then point Event Subscriptions and Interactivity at `https://<your-deployment>/eve/v1/slack`. The eve docs list the scopes it needs.

Two things to do before other people use the deployed chat page:

1. Replace `placeholderAuth()` in `agent/channels/eve.ts` with real sign-in. Until then the deployed API turns away browser requests. The simplest route on Vercel is to rerun `npx eve add channel/web` after linking and pick Sign in with Vercel.
2. The treg and Apollo connections were written from their docs and have not been run against the live services yet. Try one lookup of each before you rely on them.

## Project layout

```
config/scoring/   segment scoring models (YAML)
examples/         made-up inputs and the outputs they produce
skills/           one SKILL.md per workflow
src/core/         scoring, lint, messaging, plan, teardown, replies, pipeline
src/adapters/     treg, Apollo, Clay
src/mcp/server.ts MCP server over stdio
src/cli.ts        the gtm command
tests/            unit tests and an MCP smoke test
agent/            the eve agent: instructions, tools, connections, channels, schedule
evals/            eve evals
apps/web/         the web chat page
vercel.ts         Vercel services for the agent and the page
```

## Development

```bash
npm test               # builds, then runs the tests
npm run agent:eval     # agent evals with the scripted model
npm run scan:secrets   # run before every push
```

## License

MIT
