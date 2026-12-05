# Instructions for agents working in this repo

This repo is a set of GTM workflows: skills in `skills/`, a CLI (`npx gtm`) and an MCP server (`dist/mcp/server.js`) that share the same code in `src/`.

## Pick the workflow
| The user wants | Skill | MCP tool |
|---|---|---|
| which accounts to go after | `skills/icp-scoring` | `score_accounts` |
| people, emails, company data, rows in Clay | `skills/list-building` | `enrich_company`, `find_people`, `find_email`, `push_to_clay` |
| outbound copy written or checked | `skills/segment-messaging` | `messaging_brief`, `lint_copy` |
| a GTM plan or positioning doc | `skills/gtm-plan` | `gtm_plan` |
| a read on a company from public data | `skills/company-teardown` | `company_teardown` |
| replies sorted | `skills/reply-triage` | `triage_replies` |
| a pipeline review | `skills/pipeline-report` | `pipeline_report` |

Call `gtm_status` first to see which data sources have keys.

## Rules that apply everywhere
- Do not invent numbers, customers, quotes or case studies. Missing data stays missing and gets reported.
- Every piece of outbound copy goes through `lint_copy` before it is shown as ready.
- Never send email or messages. Produce drafts for a human.
- Only verified emails go into a sequence.
- Before a paid enrichment loop over many rows, state the expected cost and wait for a yes. Report what was spent.
- Never ask for API keys in chat and never write them into files other than a local `.env`.

## Working on the code
- `npm test` builds the project and runs the tests, including an MCP smoke test.
- `npm run scan:secrets` before pushing.
- Keep the README and skills in plain language; run `npx gtm lint README.md` after editing it.
