import { defineEval } from "eve/evals";
import { toolMessage, field } from "../_helpers";

export default defineEval({
  description: "daily_account_run falls back to the fictional examples, picks A and B tiers, and says what it skipped.",
  tags: ["daily", "mock"],
  async test(t) {
    await t.send(toolMessage("daily_account_run", { max_enrich: 10 }));
    t.succeeded();
    t.calledTool("daily_account_run", {
      count: 1,
      output: (out) => {
        const accounts = field(out, "accounts");
        const notes = JSON.stringify(field(out, "notes") ?? []);
        return (
          Array.isArray(accounts) &&
          accounts.length === 7 &&
          accounts.every((a) => ["A", "B"].includes(String(field(a, "tier"))) && typeof field(a, "brief") === "string") &&
          notes.includes("ACCOUNTS_CSV_URL is not set")
        );
      },
    });
  },
});
