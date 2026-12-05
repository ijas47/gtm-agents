---
name: gtm-plan
description: Produce a GTM plan page (value prop, ICP, how customers solve it today, what sucks about that, how we do it better, positioning, messaging, channels, buyer personas, customer journey) as Notion-ready Markdown. Use when someone wants a go-to-market plan, a positioning doc or a launch plan.
---

# GTM plan generator

## Steps
1. Interview the user, or read what they gave you, and fill a brief in the shape of `examples/gtm-plan-brief.yaml`. Ask about the gaps instead of filling them with guesses.
2. Render it:
   - MCP: `gtm_plan` with `brief_path` (or a `brief` object) and optionally `out_path`
   - eve agent: `gtm_plan` with a `brief` object, `brief_yaml` text or `use_example`; it returns the markdown instead of writing a file
   - CLI: `npx gtm plan brief.yaml --out plan.md`
3. Check the result: `todo_sections` counts sections still empty, and the page is linted for chatbot phrasing.
4. To put it in Notion, pass the Markdown as the page body to the Notion MCP's create-page tool, or paste it into a Notion page. Headings, tables and to-do items carry over.

## Rules
- Empty sections stay marked TODO. Do not write filler.
- Proof in the messaging table must be something real or "none yet".
- Positioning uses the user's words for the category, not a new one you made up.
