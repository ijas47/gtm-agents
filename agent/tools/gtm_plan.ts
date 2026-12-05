import { defineTool } from "eve/tools";
import { z } from "zod";
import { generatePlan } from "../../src/core/gtm-plan.js";
import { parsePlanBrief } from "../lib/gtm.js";
import { EXAMPLE_PLAN_BRIEF_YAML } from "../lib/bundled-data.generated.js";

export default defineTool({
  description:
    "Render a GTM plan page (value prop, ICP, how customers solve it today, what sucks, how we do it better, positioning, messaging, channels, buyer personas, customer journey) as Notion-ready Markdown. Empty sections come back marked TODO.",
  inputSchema: z.object({
    brief: z.record(z.unknown()).optional().describe("The brief as an object, in the shape of examples/gtm-plan-brief.yaml."),
    brief_yaml: z.string().optional(),
    use_example: z.boolean().optional(),
  }),
  async execute({ brief, brief_yaml, use_example }) {
    const parsed = parsePlanBrief(use_example ? { brief_yaml: EXAMPLE_PLAN_BRIEF_YAML } : { brief, brief_yaml });
    const r = generatePlan(parsed);
    return { markdown: r.markdown, todo_sections: r.todoSections, lint_ok: r.lint.ok, lint_issues: r.lint.issues.length };
  },
});
