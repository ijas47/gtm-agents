---
name: icp-scoring
description: Score and tier a list of accounts with segment-specific YAML models, using a public market-data export as input. Use when someone asks which accounts to go after first, wants an ICP turned into a ranked list, or wants scoring weights changed.
---

# ICP and account scoring

## What you need
- A CSV of accounts. Usually a public market-data export: an ads.txt or sellers.json crawl, a tech-install count list, a traffic or app ranking, a public dataset.
- One model per segment in `config/scoring/*.yaml`. Each model says which accounts belong to it (`match`), how its columns map to fields (`columns`), the weighted criteria and the disqualifiers.

## Steps
1. Look at the CSV header. If the column names differ from a model's `columns` block, edit the map, not the data.
2. If no model fits the segment, copy the closest one and change `segment`, `match`, `criteria` and `tiers`. Criterion types: `range`, `log_range` (for counts that span orders of magnitude), `match` (value to 0..1 score), `in`, `boolean`.
3. Run it:
   - MCP: `score_accounts` with `csv_path`
   - eve agent: `score_accounts` with `csv` (the CSV text), `csv_url` or `use_example`
   - CLI: `npx gtm score path/to/accounts.csv --out scored.csv`
4. Read the output with the user:
   - top drivers per account show why it ranked where it did
   - "Missing data" lists fields that scored zero because they were blank; fill them through `list-building` before trusting the tier
   - unmatched accounts fit no segment; say how many
5. When the user disagrees with a ranking, change the weights in YAML and rerun. Keep weight changes in git so the reasoning stays visible.

## Rules
- Do not invent values for blank fields. A blank scores zero and is reported.
- Weights are opinions. Say so when presenting the list.
- Do not quote a score as a prediction of revenue or conversion.
