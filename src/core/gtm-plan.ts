import { readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { lintCopy } from "./lint.js";

// Builds a GTM plan page from a structured brief. The output is Markdown that
// pastes cleanly into Notion (headings, tables, to-dos) or can be passed to the
// Notion MCP "create page" tool as the page body.
// Empty sections are marked TODO rather than filled with guesses.

const Segment = z.object({ name: z.string(), description: z.string().optional(), triggers: z.array(z.string()).default([]) });
const Persona = z.object({
  title: z.string(),
  role_in_deal: z.string().optional(),
  goals: z.array(z.string()).default([]),
  worries: z.array(z.string()).default([]),
  where_they_are: z.array(z.string()).default([]),
});
const Channel = z.object({ channel: z.string(), why: z.string().optional(), first_test: z.string().optional(), metric: z.string().optional() });
const Stage = z.object({ stage: z.string(), customer_goal: z.string().optional(), touchpoints: z.array(z.string()).default([]), our_job: z.string().optional(), exit_signal: z.string().optional() });
const Pillar = z.object({ pillar: z.string(), message: z.string(), proof: z.string().optional() });

export const PlanBrief = z.object({
  product: z.object({ name: z.string(), one_liner: z.string().optional(), category: z.string().optional() }),
  value_prop: z.string().optional(),
  icp: z
    .object({
      summary: z.string().optional(),
      firmographics: z.array(z.string()).default([]),
      segments: z.array(Segment).default([]),
      not_a_fit: z.array(z.string()).default([]),
    })
    .default({}),
  current_solutions: z.array(z.string()).default([]),
  what_sucks: z.array(z.string()).default([]),
  how_we_do_better: z.array(z.string()).default([]),
  positioning: z
    .object({
      for_who: z.string().optional(),
      who_need: z.string().optional(),
      category: z.string().optional(),
      that: z.string().optional(),
      unlike: z.string().optional(),
      we: z.string().optional(),
    })
    .default({}),
  messaging: z.array(Pillar).default([]),
  channels: z.array(Channel).default([]),
  personas: z.array(Persona).default([]),
  journey: z.array(Stage).default([]),
  open_questions: z.array(z.string()).default([]),
});
export type PlanBrief = z.infer<typeof PlanBrief>;

const TODO = "_TODO: not in the brief yet._";

const bullets = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : TODO);
const cell = (s?: string | string[]) => (Array.isArray(s) ? s.join(", ") : (s ?? "")).replace(/\|/g, "/") || "-";

export function loadPlanBrief(path: string): PlanBrief {
  return PlanBrief.parse(parseYaml(readFileSync(path, "utf8")));
}

export function renderPlan(b: PlanBrief): string {
  const p = b.positioning;
  const positioning =
    p.for_who && p.that
      ? `For **${p.for_who}**${p.who_need ? ` who ${p.who_need}` : ""}, **${b.product.name}** is ${p.category ?? b.product.category ?? "a product"} that ${p.that}.` +
        (p.unlike ? ` Unlike ${p.unlike}, ${p.we ?? "we do it differently"}.` : "")
      : TODO;

  const sections: string[] = [
    `# GTM plan: ${b.product.name}`,
    b.product.one_liner ? `> ${b.product.one_liner}` : "",
    "## 1. Value proposition",
    b.value_prop ?? TODO,
    "## 2. Ideal customer profile",
    b.icp.summary ?? "",
    "**Firmographics**",
    bullets(b.icp.firmographics),
    "**Segments**",
    b.icp.segments.length
      ? ["| Segment | Who | Buying triggers |", "|---|---|---|", ...b.icp.segments.map((s) => `| ${cell(s.name)} | ${cell(s.description)} | ${cell(s.triggers)} |`)].join("\n")
      : TODO,
    "**Not a fit**",
    bullets(b.icp.not_a_fit),
    "## 3. How customers solve it today",
    bullets(b.current_solutions),
    "## 4. What sucks about that",
    bullets(b.what_sucks),
    "## 5. How we do it better",
    bullets(b.how_we_do_better),
    "## 6. Positioning",
    positioning,
    "## 7. Messaging",
    b.messaging.length
      ? ["| Pillar | What we say | Proof we can show |", "|---|---|---|", ...b.messaging.map((m) => `| ${cell(m.pillar)} | ${cell(m.message)} | ${cell(m.proof ?? "none yet")} |`)].join("\n")
      : TODO,
    "## 8. Channels",
    b.channels.length
      ? ["| Channel | Why | First test | Metric |", "|---|---|---|---|", ...b.channels.map((c) => `| ${cell(c.channel)} | ${cell(c.why)} | ${cell(c.first_test)} | ${cell(c.metric)} |`)].join("\n")
      : TODO,
    "## 9. Buyer personas",
    b.personas.length
      ? b.personas
          .map((x) =>
            [
              `### ${x.title}${x.role_in_deal ? ` (${x.role_in_deal})` : ""}`,
              `**Goals:** ${x.goals.join("; ") || "-"}`,
              `**Worries:** ${x.worries.join("; ") || "-"}`,
              `**Where to find them:** ${x.where_they_are.join("; ") || "-"}`,
            ].join("\n\n"),
          )
          .join("\n\n")
      : TODO,
    "## 10. Customer journey",
    b.journey.length
      ? ["| Stage | Customer is trying to | Touchpoints | Our job | Moves on when |", "|---|---|---|---|---|", ...b.journey.map((s) => `| ${cell(s.stage)} | ${cell(s.customer_goal)} | ${cell(s.touchpoints)} | ${cell(s.our_job)} | ${cell(s.exit_signal)} |`)].join("\n")
      : TODO,
    "## Open questions",
    b.open_questions.length ? b.open_questions.map((q) => `- [ ] ${q}`).join("\n") : "- [ ] None logged yet",
  ];
  return sections.filter((s) => s !== "").join("\n\n") + "\n";
}

export function generatePlan(b: PlanBrief) {
  const markdown = renderPlan(b);
  const lint = lintCopy(markdown);
  const todo = (markdown.match(/_TODO:/g) ?? []).length;
  return { markdown, lint, todoSections: todo };
}
