import { defineTool } from "eve/tools";
import { z } from "zod";
import { draftBrief } from "../../src/core/messaging.js";
import { findSegment, loadMessagingSegments } from "../lib/gtm.js";

export default defineTool({
  description:
    "Build a writing brief for one segment from the messaging file, optionally for one account and an observed signal. Write the draft from this brief only, then run lint_copy with the same segment.",
  inputSchema: z.object({
    segment: z.string().optional().describe("Omit to list the known segments."),
    account_name: z.string().optional(),
    signal: z.string().optional().describe("Something you actually observed, such as a hiring post. Never invent one."),
    messaging_yaml: z.string().optional(),
  }),
  async execute({ segment, account_name, signal, messaging_yaml }) {
    if (!segment) return { segments: loadMessagingSegments(messaging_yaml).map((s) => s.segment) };
    return { brief: draftBrief(findSegment(segment, messaging_yaml), { name: account_name, signal }) };
  },
});
