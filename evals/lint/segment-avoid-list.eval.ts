import { defineEval } from "eve/evals";
import { toolMessage, field } from "../_helpers";

export default defineEval({
  description: "lint_copy applies a segment's avoid list on top of the base rules.",
  tags: ["lint", "mock"],
  async test(t) {
    await t.send(
      toolMessage("lint_copy", {
        text: "Hi Sam, we run a best-in-class review of ads.txt files. Want me to send yours?",
        segment: "streaming-publishers",
      }),
    );
    t.succeeded();
    t.calledTool("lint_copy", {
      count: 1,
      output: (out) => {
        const issues = field(out, "issues");
        return field(out, "ok") === false && Array.isArray(issues) && issues.some((i) => String(field(i, "rule")).startsWith("segment-avoid"));
      },
    });
  },
});
