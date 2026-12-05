import { defineAgent } from "eve";
import type { ApprovalPolicy } from "eve/tools/approval";
import { scriptedModel } from "./lib/mock-model";

// Anything that looks like it sends, posts or writes outside the app needs a person,
// on top of each tool's own approval setting. The stricter of the two always wins.
const WRITE_VERBS = /(^|__)(send|post|publish|create|update|delete|remove|write|push|upload|invite|reply)[_a-z]*/i;

const approval: ApprovalPolicy = ({ toolName, toolAnnotations }) => {
  if (toolAnnotations?.destructiveHint === true) return "user-approval";
  if (WRITE_VERBS.test(toolName)) return "user-approval";
  return undefined;
};

export default defineAgent({
  // A Vercel AI Gateway model ID. Override at build time with GTM_AGENTS_MODEL.
  // GTM_AGENTS_MOCK_MODEL=1 swaps in a scripted model so evals run with no model key.
  model: process.env.GTM_AGENTS_MOCK_MODEL === "1" ? scriptedModel : (process.env.GTM_AGENTS_MODEL ?? "anthropic/claude-sonnet-5"),
  // No shell, file or web tools: the agent works through its own GTM tools and connections.
  defaultTools: false,
  approval,
});
