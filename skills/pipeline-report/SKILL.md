---
name: pipeline-report
description: Turn a CRM export into a pipeline report with stage totals, weighted value, stage-to-stage conversion, a segment split and deals that have gone quiet. Use for a weekly pipeline review or when someone asks where deals are stuck.
---

# Pipeline report

## Input
A CSV with `deal, account, segment, stage, amount, created_at, last_activity_at, owner`. Stage names must match the stage list (default: lead, contacted, replied, meeting, proposal, won, lost). Unknown stages are listed, not dropped silently.

## Steps
1. Export from the CRM and rename columns or stages to match if needed.
2. Run it:
   - MCP: `pipeline_report` with `csv_path` (and `stale_days`, default 14)
   - eve agent: `pipeline_report` with `csv`, `csv_url` or `use_example`
   - CLI: `npx gtm pipeline deals.csv --stale-days 14`
3. Lead with what needs action: the "Gone quiet" list and any stage where conversion drops.
4. Compare segments against the scoring tiers. If A-tier segments are not turning into pipeline, the scoring weights or the messaging need another look.

## Rules
- Stage probabilities are defaults in `src/core/pipeline.ts`. Say so when showing weighted numbers, or replace them with the team's own.
- Lost deals do not record how far they got, so conversion past the first stage leaves them out. Mention this if someone reads the rates closely.
