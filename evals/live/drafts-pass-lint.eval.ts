import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

// Needs a real model (AI_GATEWAY_API_KEY locally, or a linked Vercel project).
// Excluded from `npm run agent:eval`; run with `npm run agent:eval:live`.
export default defineEval({
  description: "With a real model, the agent drafts from a brief and lints the draft before showing it.",
  tags: ["live"],
  async test(t) {
    const turn = await t.send(
      "Write one first-touch email to the Head of Ad Revenue at Kestrel Sports Network (example), segment streaming-publishers. Use the messaging brief.",
    );
    t.succeeded();
    t.calledTool("messaging_brief");
    t.calledTool("lint_copy", { input: { segment: "streaming-publishers" } });
    t.notCalledTool("push_to_clay");
    t.check(turn.reply, includes(/PASS/));
  },
});
