import { defineEval } from "eve/evals";
import { toolMessage, field } from "../_helpers";

export default defineEval({
  description: "score_accounts ranks the fictional example accounts the same way the CLI does.",
  tags: ["scoring", "mock"],
  async test(t) {
    await t.send(toolMessage("score_accounts", { use_example: true }));
    t.succeeded();
    t.calledTool("score_accounts", {
      count: 1,
      output: (out) => {
        const table = String(field(out, "table") ?? "");
        const firstRow = table.split("\n").find((l) => l.startsWith("| 1 |")) ?? "";
        return firstRow.includes("Kestrel Sports Network") && field(field(out, "tiers"), "A") === 4 && field(out, "unmatched") === 1;
      },
    });
  },
});
