---
name: segment-messaging
description: Write outbound messages per segment from a messaging file, then lint them for em dashes, chatbot phrasing and length before anything is sent. Use when drafting cold emails, LinkedIn notes or follow-ups, or when checking someone else's copy.
---

# Messaging per segment

## Inputs
A messaging YAML (see `examples/messaging.yaml`). One block per segment: persona, pain in their words, proof a buyer can open and check, offer, call to action, phrases to avoid, and word limits.

## Steps
1. Get the brief: `messaging_brief` with the file, the segment and, if you have one, the account and an observed signal (a hiring post, a new partner in their ads.txt, a funding round).
2. Write the draft from the brief only. Short sentences. One ask. No claims that are not in `proof`.
3. Lint it: `lint_copy` with `messaging_file` and `segment` so the segment's own avoid list and limits apply. CLI: `npx gtm lint draft.txt --max-words 110`.
4. If it is BLOCKED, rewrite the flagged lines yourself. `npx gtm lint draft.txt --fix` only swaps dash punctuation for commas; it does not rewrite phrases.
5. Show the user the draft and the lint result together.

## What the lint blocks
Em dashes and dash substitutes, chatbot words and constructions (the full list with patterns is in `src/core/lint-rules.ts`), drafts over the word limit, and anything on the segment's avoid list. Softer words are warnings.

## Rules
- No invented numbers, customers or case studies. If `proof` is empty, the message makes no claims.
- No fake personalisation ("loved your recent post") unless you read the post.
- Never send. Drafts go to the user.
