import { defineEval } from "eve/evals";
import { toolMessage, field } from "../_helpers";

export default defineEval({
  description: "score_accounts disqualifies an account that trips a disqualify rule.",
  tags: ["scoring", "mock"],
  async test(t) {
    await t.send(toolMessage("score_accounts", { use_example: true }));
    t.succeeded();
    t.calledTool("score_accounts", {
      output: (out) => /\| Tinyreel \(example\) \|[^\n]*\| DQ \|/.test(String(field(out, "table") ?? "")),
    });
  },
});
