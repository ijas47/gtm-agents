---
name: reply-triage
description: Sort outbound replies into meeting, interested, referral, pricing question, using an alternative, not now, not interested, unsubscribe, out of office and bounce, each with the phrases that triggered it and a next action. Use when an inbox of campaign replies needs working through.
---

# Reply triage

## Steps
1. Export replies as JSON: `[{ "id", "from", "subject", "body" }]`. Quoted earlier messages are stripped before matching.
2. Run it:
   - MCP: `triage_replies` with `json_path` or `replies`
   - eve agent: `triage_replies` with `replies` or `use_example`
   - CLI: `npx gtm triage replies.json`
3. Work the "Answer today" list first: meetings, interest, referrals and pricing questions.
4. Apply the housekeeping right away: unsubscribes and bounces get suppressed everywhere, out-of-office pauses until the return date, not-now gets a dated follow-up.
5. Read anything marked `unclear` or `low` confidence yourself, with the thread.

## Rules
- Draft responses for the user to send. Do not send.
- An unsubscribe is final. Do not put that address in a new sequence later.
