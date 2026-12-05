---
name: company-teardown
description: Tear down a company from public signals (GitHub stars, npm downloads, open roles on Greenhouse, Ashby or Lever, pricing page) and write a 30/60/90 GTM plan. Use before an interview, a pitch or a partnership call, or to size up a competitor.
---

# Company teardown

## Inputs
Company name, and as many of these as you can find: GitHub repos (`owner/repo`), npm packages, the job board (`ats` and `board` from the careers URL, for example `job-boards.greenhouse.io/<board>`), and the pricing page URL. See `examples/teardown.yaml`.

## Steps
1. Find the inputs from the company's site and GitHub org. Check the careers link to see which job system they use.
2. Run it:
   - MCP: `company_teardown`
   - CLI: `npx gtm teardown company.yaml --out teardown.md`
3. Sources and keys:
   - GitHub, npm and the three job boards are public and need no key. `GITHUB_TOKEN` only raises rate limits.
   - With no board given, open roles come from `treg.companies.jobs` (needs `TREG_TOKEN`).
   - A pricing page rendered in the browser shows no prices on a plain fetch; with `TREG_TOKEN` set it retries through `treg.web.extract`.
4. Read the "Not collected" section and tell the user what is missing.
5. Edit the 30/60/90 with what you know about the company. The generated plan is a starting draft keyed off the signals.

## Rules
- Every number links to its source. Do not add numbers you did not collect.
- Readings are hypotheses. Phrase them that way in anything shared with the company.
