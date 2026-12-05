// Rule-based reply triage. Fast, cheap and explainable: every label comes with
// the phrases that triggered it. Hand the "unclear" bucket to a human or a model.

export type ReplyCategory =
  | "bounce"
  | "out_of_office"
  | "unsubscribe"
  | "not_now"
  | "not_interested"
  | "referral"
  | "meeting"
  | "pricing_question"
  | "using_alternative"
  | "interested"
  | "question"
  | "unclear";

export interface Reply {
  id: string;
  from?: string;
  subject?: string;
  body: string;
  received_at?: string;
}

export interface Triage {
  id: string;
  from?: string;
  category: ReplyCategory;
  confidence: "high" | "medium" | "low";
  matched: string[];
  next_action: string;
  referral_email?: string;
  return_date?: string;
}

const RULES: { category: ReplyCategory; patterns: RegExp[]; action: string }[] = [
  { category: "bounce", patterns: [/delivery (status notification|has failed)/i, /undeliverable/i, /address (not found|couldn'?t be found)/i, /mailbox (unavailable|not found|full)/i, /message (was not|wasn'?t) delivered/i], action: "Mark the address invalid and remove it from every sequence." },
  { category: "out_of_office", patterns: [/out of (the )?office/i, /\bon (annual |parental |maternity |paternity )?leave\b/i, /\baway (until|till|from)\b/i, /\bauto(matic)?[- ]?reply\b/i, /limited access to (my )?email/i], action: "Pause the sequence and resume the day after they return." },
  { category: "unsubscribe", patterns: [/\bunsubscribe\b/i, /\bremove me\b/i, /\bstop (emailing|contacting|messaging)\b/i, /take me off/i, /do not (contact|email)/i], action: "Suppress the contact everywhere today. No reply needed beyond a short confirmation if your policy requires one." },
  { category: "not_now", patterns: [/\bnot (right )?now\b/i, /next (quarter|year|month)/i, /\b(revisit|reconnect|check back) (in|later|after)\b/i, /\bin a few months\b/i, /\bno budget (this|until)\b/i, /\bafter (q[1-4]|the new year)\b/i], action: "Set a follow-up task for the date they gave (or 90 days) and stop the sequence." },
  { category: "not_interested", patterns: [/\bnot interested\b/i, /\bno thanks?\b/i, /\bnot a (good )?fit\b/i, /\bwe'?re (all )?(good|set)\b/i, /\bnot for us\b/i, /\bplease pass\b/i], action: "Close as not interested, note the reason if they gave one, stop the sequence." },
  { category: "referral", patterns: [/\b(reach out|talk|speak) to\b/i, /\bbetter (person|contact|fit)\b/i, /\b(cc'?ing|cc'?d|looping in|loop in|copying)\b/i, /\bhandles (this|that)\b/i, /\bthe right person\b/i], action: "Thank them, write to the referred person citing the referral, and keep the referrer copied if they offered." },
  { category: "meeting", patterns: [/\b(let'?s|happy to|can) (chat|talk|meet|connect|hop on)\b/i, /\bsend (me|over) (some )?times\b/i, /\b(calendly|cal\.com|book a time)\b/i, /\bhow about (mon|tue|wed|thu|fri)/i, /\b(free|available) (on|next|this|tomorrow)\b/i, /\bset up a call\b/i], action: "Reply within the hour with two specific slots or a booking link, and confirm who else should join." },
  { category: "pricing_question", patterns: [/\bhow much\b/i, /\bpricing\b/i, /\bwhat does it cost\b/i, /\bprice\b/i], action: "Answer with a real range and what drives it, then offer a call to scope." },
  { category: "using_alternative", patterns: [/\bwe (already )?(use|have|work with)\b/i, /\balready (have|using|working with)\b/i, /\bhappy with (our|the) current\b/i, /\bbuilt (it|this|our own) in[- ]house\b/i], action: "Ask one question about what they would change in the current setup. If nothing, close politely." },
  { category: "interested", patterns: [/\binterested\b/i, /\btell me more\b/i, /\bsounds (good|interesting)\b/i, /\bsend (it )?over\b/i, /\bcurious\b/i, /\bmore (info|details)\b/i], action: "Send the one asset they asked for and propose a call in the same message." },
];

export function stripQuoted(body: string): string {
  const lines = body.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .{5,200}wrote:\s*$/.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line.trim()) || /^From: /i.test(line.trim())) break;
    if (line.trim().startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").trim();
}

export function triageReply(r: Reply): Triage {
  const text = `${r.subject ?? ""}\n${stripQuoted(r.body)}`;
  for (const rule of RULES) {
    const hits = rule.patterns.map((p) => text.match(p)?.[0]).filter((m): m is string => Boolean(m));
    if (hits.length === 0) continue;
    // "not interested" inside a not-now reply should stay not-now, which the rule order handles.
    const t: Triage = {
      id: r.id,
      from: r.from,
      category: rule.category,
      confidence: hits.length > 1 ? "high" : "medium",
      matched: hits,
      next_action: rule.action,
    };
    if (rule.category === "referral") t.referral_email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0];
    if (rule.category === "out_of_office") {
      t.return_date = text.match(/\b(?:until|till|back on|returning(?: on)?)\s+([A-Z][a-z]+ \d{1,2}(?:st|nd|rd|th)?|\d{1,2} [A-Z][a-z]+|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/)?.[1];
    }
    return t;
  }
  if (text.includes("?")) {
    return { id: r.id, from: r.from, category: "question", confidence: "low", matched: ["?"], next_action: "Answer the question directly in two or three lines." };
  }
  return { id: r.id, from: r.from, category: "unclear", confidence: "low", matched: [], next_action: "Read it yourself or pass it to the model with the thread." };
}

export function triageReplies(replies: Reply[]) {
  const results = replies.map(triageReply);
  const counts: Partial<Record<ReplyCategory, number>> = {};
  for (const t of results) counts[t.category] = (counts[t.category] ?? 0) + 1;
  const urgent = results.filter((t) => ["meeting", "interested", "referral", "pricing_question"].includes(t.category));
  return { results, counts, urgent };
}

export function triageToMarkdown(out: ReturnType<typeof triageReplies>): string {
  const L = ["# Reply triage", "| Category | Count |", "|---|---|", ...Object.entries(out.counts).map(([k, v]) => `| ${k} | ${v} |`)];
  L.push("", "## Answer today");
  L.push(out.urgent.length ? out.urgent.map((t) => `- **${t.from ?? t.id}** (${t.category}): ${t.next_action}`).join("\n") : "Nothing urgent.");
  L.push("", "## Everything", "| Reply | From | Category | Confidence | Why | Next |", "|---|---|---|---|---|---|");
  for (const t of out.results) L.push(`| ${t.id} | ${t.from ?? "-"} | ${t.category} | ${t.confidence} | ${t.matched.join("; ").replace(/\|/g, "/") || "-"} | ${t.next_action} |`);
  return L.join("\n") + "\n";
}
