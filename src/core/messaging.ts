import { readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { lintCopy, type LintResult } from "./lint.js";

// A segment messaging file holds what is true for one segment: the pain in
// their words, proof you can actually show, and the ask. Drafts are written by
// the agent from this file and then must pass the lint before anyone sends them.

export const SegmentMessaging = z.object({
  segment: z.string(),
  persona: z.string(),
  pain: z.array(z.string()).min(1),
  proof: z.array(z.string()).default([]), // only things you can link to or show
  offer: z.string(),
  cta: z.string(),
  avoid: z.array(z.string()).default([]),
  limits: z
    .object({ maxWords: z.number().default(110), maxSubjectChars: z.number().default(50) })
    .default({ maxWords: 110, maxSubjectChars: 50 }),
});
export type SegmentMessaging = z.infer<typeof SegmentMessaging>;

export function parseMessaging(yamlText: string): SegmentMessaging[] {
  const raw = parseYaml(yamlText);
  const list = Array.isArray(raw) ? raw : raw?.segments;
  return z.array(SegmentMessaging).parse(list);
}

export function loadMessaging(path: string): SegmentMessaging[] {
  return parseMessaging(readFileSync(path, "utf8"));
}

// Checks a draft against the lint plus the segment's own "avoid" list.
export function checkDraft(draft: string, seg: SegmentMessaging): LintResult {
  const extraRules = seg.avoid.map((phrase, i) => ({
    id: `segment-avoid-${i + 1}`,
    pattern: new RegExp(`\\b${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"),
    severity: "block" as const,
    message: `Segment "${seg.segment}" avoids "${phrase}".`,
  }));
  return lintCopy(draft, { maxWords: seg.limits.maxWords, maxSubjectChars: seg.limits.maxSubjectChars, extraRules });
}

// A brief the agent turns into copy. Deliberately plain: facts in, no adjectives.
export function draftBrief(seg: SegmentMessaging, account?: { name?: string; signal?: string }): string {
  return [
    `Segment: ${seg.segment}`,
    `Writing to: ${seg.persona}${account?.name ? ` at ${account.name}` : ""}`,
    account?.signal ? `Why now (observed signal): ${account.signal}` : "Why now: none observed, so do not invent one",
    `Pain, in their words: ${seg.pain.join("; ")}`,
    `Proof we can show: ${seg.proof.length ? seg.proof.join("; ") : "none yet, so make no claims"}`,
    `Offer: ${seg.offer}`,
    `Ask: ${seg.cta}`,
    `Rules: under ${seg.limits.maxWords} words, subject under ${seg.limits.maxSubjectChars} chars, no dashes as punctuation, no hype words, no made-up numbers.`,
  ].join("\n");
}
