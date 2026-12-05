import { defineTool } from "eve/tools";
import { z } from "zod";
import { formatIssues, lintCopy } from "../../src/core/lint.js";
import { checkDraft } from "../../src/core/messaging.js";
import { findSegment } from "../lib/gtm.js";

export default defineTool({
  description:
    "Check outbound copy for em dashes, chatbot phrasing and length. ok=false means the draft must be rewritten before anyone sees it as ready. Pass a segment to apply that segment's banned phrases and word limits.",
  inputSchema: z.object({
    text: z.string().min(1),
    max_words: z.number().int().positive().optional(),
    segment: z.string().optional(),
    messaging_yaml: z.string().optional().describe("Messaging file as YAML text. Defaults to the bundled example messaging."),
  }),
  async execute({ text, max_words, segment, messaging_yaml }) {
    const r = segment ? checkDraft(text, findSegment(segment, messaging_yaml)) : lintCopy(text, { maxWords: max_words });
    return { ok: r.ok, words: r.words, verdict: r.ok ? "PASS" : "BLOCKED", issues: r.issues, summary: formatIssues(r) };
  },
});
