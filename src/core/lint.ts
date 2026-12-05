import { RULES, type LintRule, type Severity } from "./lint-rules.js";

export interface LintIssue {
  rule: string;
  severity: Severity;
  message: string;
  match: string;
  line: number;
  column: number;
}

export interface LintOptions {
  maxWords?: number; // e.g. 120 for a first-touch email
  maxSubjectChars?: number;
  maxExclamations?: number;
  extraRules?: LintRule[];
  disable?: string[];
  includeCode?: boolean; // by default Markdown code spans and fenced blocks are skipped
}

export interface LintResult {
  ok: boolean; // false when any blocking issue is present
  issues: LintIssue[];
  words: number;
}

// Blank out code so command lines like `npm run x -- --flag` are not flagged.
// Same length replacement keeps line and column numbers right.
export function maskCode(text: string): string {
  const blank = (m: string) => m.replace(/[^\n]/g, " ");
  return text.replace(/```[\s\S]*?```/g, blank).replace(/`[^`\n]+`/g, blank);
}

function position(text: string, index: number) {
  const before = text.slice(0, index);
  const line = before.split("\n").length;
  const column = index - before.lastIndexOf("\n");
  return { line, column };
}

export function lintCopy(input: string, opts: LintOptions = {}): LintResult {
  const text = opts.includeCode ? input : maskCode(input);
  const rules = [...RULES, ...(opts.extraRules ?? [])].filter((r) => !opts.disable?.includes(r.id));
  const issues: LintIssue[] = [];

  for (const rule of rules) {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : rule.pattern.flags + "g");
    for (const m of text.matchAll(re)) {
      issues.push({ rule: rule.id, severity: rule.severity, message: rule.message, match: m[0], ...position(text, m.index ?? 0) });
    }
  }

  const words = (text.match(/\b[\w'-]+\b/g) ?? []).length;
  if (opts.maxWords && words > opts.maxWords) {
    issues.push({ rule: "too-long", severity: "block", message: `${words} words, limit is ${opts.maxWords}.`, match: "", line: 1, column: 1 });
  }

  const subject = text.match(/^subject:\s*(.*)$/im);
  if (subject && opts.maxSubjectChars && subject[1].length > opts.maxSubjectChars) {
    issues.push({ rule: "long-subject", severity: "warn", message: `Subject is ${subject[1].length} chars, limit is ${opts.maxSubjectChars}.`, match: subject[1], line: 1, column: 1 });
  }

  const bangs = (text.match(/!/g) ?? []).length;
  if (bangs > (opts.maxExclamations ?? 1)) {
    issues.push({ rule: "exclamations", severity: "warn", message: `${bangs} exclamation marks.`, match: "!", line: 1, column: 1 });
  }

  issues.sort((a, b) => a.line - b.line || a.column - b.column);
  return { ok: !issues.some((i) => i.severity === "block"), issues, words };
}

// Mechanical fixes only: dashes. Phrases need a human or the model to rewrite.
export function autofixDashes(text: string): string {
  return text
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/ \u2013 /g, ", ")
    .replace(/ -- /g, ", ");
}

export function formatIssues(r: LintResult): string {
  if (r.issues.length === 0) return "Clean.";
  return r.issues
    .map((i) => `${i.severity.toUpperCase()} ${i.line}:${i.column} ${i.rule}${i.match ? ` "${i.match}"` : ""}: ${i.message}`)
    .join("\n");
}
