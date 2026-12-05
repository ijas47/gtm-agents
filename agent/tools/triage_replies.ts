import { defineTool } from "eve/tools";
import { z } from "zod";
import { triageReplies, triageToMarkdown, type Reply } from "../../src/core/replies.js";
import { EXAMPLE_REPLIES_JSON } from "../lib/bundled-data.generated.js";

export default defineTool({
  description:
    "Label campaign replies (meeting, interested, referral, pricing question, using an alternative, not now, not interested, unsubscribe, out of office, bounce) with the phrases behind each label and a next action.",
  inputSchema: z.object({
    replies: z
      .array(z.object({ id: z.string(), from: z.string().optional(), subject: z.string().optional(), body: z.string() }))
      .optional(),
    use_example: z.boolean().optional(),
  }),
  async execute({ replies, use_example }) {
    const list: Reply[] = use_example || !replies ? JSON.parse(EXAMPLE_REPLIES_JSON) : replies;
    const out = triageReplies(list);
    return { counts: out.counts, urgent: out.urgent, markdown: triageToMarkdown(out) };
  },
});
