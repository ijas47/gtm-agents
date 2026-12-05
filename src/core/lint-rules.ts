// Phrases that make outbound copy read like it came from a template or a chatbot.
// "block" fails the lint. "warn" is reported but does not fail.
// Add your own; keep each pattern narrow enough that it does not fire on normal prose.

export type Severity = "block" | "warn";

export interface LintRule {
  id: string;
  pattern: RegExp;
  severity: Severity;
  message: string;
}

const EM = "\u2014";
const EN = "\u2013";

export const RULES: LintRule[] = [
  { id: "em-dash", pattern: new RegExp(EM, "g"), severity: "block", message: "Em dash. Use a comma, a full stop or brackets." },
  { id: "en-dash-as-dash", pattern: new RegExp(` ${EN} `, "g"), severity: "block", message: "Spaced en dash used as a dash. Rewrite the sentence." },
  { id: "double-hyphen", pattern: / -- /g, severity: "block", message: "Double hyphen used as a dash." },

  { id: "delve", pattern: /\bdelv(e|es|ed|ing)\b/gi, severity: "block", message: "\"delve\" is a chatbot tell." },
  { id: "elevate", pattern: /\belevat(e|es|ed|ing)\b/gi, severity: "block", message: "\"elevate\" is filler. Say what changes." },
  { id: "todays-world", pattern: /\bin today'?s (fast[- ]paced |digital |modern |ever[- ]changing )?(world|landscape|market|environment)\b/gi, severity: "block", message: "Throat-clearing opener." },
  { id: "ever-evolving", pattern: /\bever[- ](evolving|changing)\b/gi, severity: "block", message: "Cliche." },
  { id: "not-just-but", pattern: /\bnot (just|only|merely) [^.!?\n]{1,60}?,? but (also )?/gi, severity: "block", message: "\"not just X but Y\" construction." },
  { id: "isnt-its", pattern: /\b(it|this) (isn'?t|is not) (just )?(about )?[^.!?\n]{1,40}[.;,] (it'?s|it is)\b/gi, severity: "block", message: "\"It isn't X. It's Y.\" construction." },
  { id: "hope-finds-you", pattern: /\bhope (this|my) (email|message|note) finds you\b/gi, severity: "block", message: "Template opener." },
  { id: "dive-in", pattern: /\b(let'?s|we'?ll) dive (in|into|deep)\b|\bdeep dive\b/gi, severity: "block", message: "Cliche." },
  { id: "tapestry", pattern: /\b(rich )?tapestry\b/gi, severity: "block", message: "Chatbot word." },
  { id: "testament", pattern: /\bis a testament to\b/gi, severity: "block", message: "Chatbot phrase." },
  { id: "game-changer", pattern: /\bgame[- ]chang(er|ing)\b/gi, severity: "block", message: "Hype word." },
  { id: "revolutionize", pattern: /\brevolutioni[sz](e|es|ed|ing)\b/gi, severity: "block", message: "Hype word." },
  { id: "unlock", pattern: /\bunlock(s|ed|ing)? (the |your |new )?(full )?(potential|power|value|growth)\b/gi, severity: "block", message: "\"unlock potential\" is filler." },
  { id: "supercharge", pattern: /\bsupercharg(e|es|ed|ing)\b/gi, severity: "block", message: "Hype word." },
  { id: "navigate-complexities", pattern: /\bnavigat(e|ing) the (complexities|intricacies|landscape)\b/gi, severity: "block", message: "Chatbot phrase." },
  { id: "look-no-further", pattern: /\blook no further\b/gi, severity: "block", message: "Ad copy cliche." },
  { id: "worth-noting", pattern: /\bit'?s worth noting\b|\bit is important to note\b/gi, severity: "block", message: "Filler." },
  { id: "realm", pattern: /\bin the realm of\b/gi, severity: "block", message: "Chatbot phrase." },
  { id: "embark", pattern: /\bembark(s|ed|ing)? on\b/gi, severity: "block", message: "Chatbot phrase." },
  { id: "seamless", pattern: /\bseamless(ly)?\b/gi, severity: "warn", message: "\"seamless\" rarely survives a demo. Be specific." },
  { id: "cutting-edge", pattern: /\b(cutting|leading|bleeding)[- ]edge\b/gi, severity: "warn", message: "Hype word." },
  { id: "leverage-verb", pattern: /\bleverag(e|es|ed|ing)\b/gi, severity: "warn", message: "Try \"use\"." },
  { id: "robust", pattern: /\brobust\b/gi, severity: "warn", message: "Vague. What does it survive?" },
  { id: "synergy", pattern: /\bsynerg(y|ies|istic)\b/gi, severity: "warn", message: "Jargon." },
  { id: "empower", pattern: /\bempower(s|ed|ing)?\b/gi, severity: "warn", message: "Vague verb." },
  { id: "quick-question", pattern: /^\s*quick question\b/gim, severity: "warn", message: "Overused opener." },
  { id: "circle-back", pattern: /\b(circle|circling) back\b|\btouch(ing)? base\b/gi, severity: "warn", message: "Overused follow-up phrase." },
];
