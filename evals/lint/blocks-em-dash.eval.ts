import { defineEval } from "eve/evals";
import { toolMessage, field } from "../_helpers";

export default defineEval({
  description: "lint_copy blocks a draft that uses an em dash and a chatbot opener.",
  tags: ["lint", "mock"],
  async test(t) {
    await t.send(toolMessage("lint_copy", { text: "I hope this email finds you well \u2014 quick question about your video ads." }));
    t.succeeded();
    t.calledTool("lint_copy", {
      count: 1,
      output: (out) => field(out, "ok") === false && field(out, "verdict") === "BLOCKED",
    });
  },
});
