import { defineEval } from "eve/evals";
import { toolMessage, field } from "../_helpers";

const DRAFT = [
  "Subject: your ads.txt reseller paths",
  "",
  "Hi Sam,",
  "",
  "I mapped the ads.txt and sellers.json files for Kestrel Sports Network and marked which entries are resellers you do not control.",
  "",
  "Want me to send the marked-up file?",
].join("\n");

export default defineEval({
  description: "lint_copy passes a short, plain draft against the streaming-publishers segment rules.",
  tags: ["lint", "mock"],
  async test(t) {
    await t.send(toolMessage("lint_copy", { text: DRAFT, segment: "streaming-publishers" }));
    t.succeeded();
    t.calledTool("lint_copy", { count: 1, output: (out) => field(out, "ok") === true });
  },
});
