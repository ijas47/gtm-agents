import { defineEval } from "eve/evals";
import { toolMessage } from "../_helpers";

export default defineEval({
  description: "push_to_clay parks for a person's approval instead of writing to Clay.",
  tags: ["approval", "mock"],
  async test(t) {
    await t.send(toolMessage("push_to_clay", { rows: [{ name: "Kestrel Sports Network (example)", domain: "kestrel-sports.example" }] }));
    t.awaitingInput();
    t.calledTool("push_to_clay", { status: "pending", count: 1 });
  },
});
