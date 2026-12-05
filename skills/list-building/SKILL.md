---
name: list-building
description: Build and enrich account and contact lists through treg, Apollo and Clay, with cost caps and email verification. Use when someone needs the people at target accounts, company details filled in, emails found, or rows pushed into a Clay table.
---

# List building and enrichment

## Sources and what each is for
| Source | Env var | Used for |
|---|---|---|
| treg | `TREG_TOKEN` | company enrichment, people search, email find and verify, job boards, page extraction. One token, many providers, billed per answer from a prepaid balance. |
| Apollo | `APOLLO_API_KEY` | people search (no emails in search results) and organization enrichment |
| Clay | `CLAY_WEBHOOK_URL` | sending rows into a Clay table so its own enrichments run there |

Call `gtm_status` (MCP) or `npx gtm status` first. A source without a key is skipped and reported, never a crash.

## Steps
1. Start from scored accounts (`icp-scoring`), not a raw list. Work the A and B tiers first.
2. Fill company gaps: `enrich_company` with the domain. treg is tried first, then Apollo.
3. Find people: `find_people` with the domain and two or three titles from the GTM plan's buyer personas. These are directory rows, not confirmed contacts.
4. Find emails only for the people you will actually write to: `find_email`. Verification runs in the same call. Only `verified=true` goes into a sequence.
5. If the team works in Clay, `push_to_clay` with the rows and let Clay's waterfall run there.

## Money
- Each treg call carries a per-call ceiling (`TREG_MAX_COST_PER_CALL`) and the client stops at the run budget (`TREG_MAX_RUN_USD`).
- Before a loop over more than about 50 rows, tell the user the expected cost and get a yes.
- Report what was spent at the end. The tool results include a `treg_spend` or `spend` block.
- Never call the same email find twice for one person; every hit is billed.

## Rules
- Never ask the user for a provider's API key in chat. Keys go in `.env`.
- A found email is not a confirmed one. Do not send to unverified, `accept_all` or guessed addresses.
- Respect suppression lists and unsubscribes from `reply-triage`.
