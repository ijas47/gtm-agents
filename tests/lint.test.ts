import { describe, expect, it } from "vitest";
import { autofixDashes, lintCopy } from "../src/core/lint.js";
import { checkDraft, SegmentMessaging } from "../src/core/messaging.js";

const ids = (t: string) => lintCopy(t).issues.map((i) => i.rule);

describe("lintCopy blocks", () => {
  it("em dashes and dash substitutes", () => {
    expect(ids("We ship fast \u2014 really fast.")).toContain("em-dash");
    expect(ids("We ship fast \u2013 really fast.")).toContain("en-dash-as-dash");
    expect(ids("We ship fast -- really fast.")).toContain("double-hyphen");
    expect(lintCopy("We ship fast \u2014 really.").ok).toBe(false);
  });

  it("does not flag hyphens and number ranges", () => {
    expect(lintCopy("A two-step setup for 10\u201320 people, built in-house.").ok).toBe(true);
  });

  it("chatbot words", () => {
    expect(ids("Let me delve into your stack.")).toContain("delve");
    expect(ids("This will elevate your pipeline.")).toContain("elevate");
    expect(ids("In today's fast-paced world, teams struggle.")).toContain("todays-world");
    expect(ids("I hope this email finds you well.")).toContain("hope-finds-you");
  });

  it("the not-just-X-but-Y construction", () => {
    expect(ids("It's not just a tool, but a partner.")).toContain("not-just-but");
    expect(ids("We help not only sales but also marketing.")).toContain("not-just-but");
  });

  it("reports line and column", () => {
    const [issue] = lintCopy("Hi Sam,\nLet's delve in.").issues;
    expect(issue.line).toBe(2);
    expect(issue.column).toBe(7);
  });
});

describe("lintCopy warnings and limits", () => {
  it("warns but passes on softer words", () => {
    const r = lintCopy("We leverage a seamless setup.");
    expect(r.ok).toBe(true);
    expect(r.issues.map((i) => i.severity)).toEqual(["warn", "warn"]);
  });

  it("enforces word limits", () => {
    const r = lintCopy("word ".repeat(30), { maxWords: 20 });
    expect(r.ok).toBe(false);
    expect(r.issues[0].rule).toBe("too-long");
  });

  it("passes plain copy", () => {
    const r = lintCopy("Subject: your ads.txt\n\nHi Sam, saw you added 12 resellers last month. Worth a 15 minute call?");
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([]);
  });

  it("skips Markdown code but still checks prose around it", () => {
    expect(lintCopy("Run `npm run x -- --target dir` first.").ok).toBe(true);
    expect(lintCopy("```\nnpm run x -- --y\n```\nThen delve in.").issues.map((i) => i.rule)).toEqual(["delve"]);
    expect(lintCopy("Run `a -- b` now.", { includeCode: true }).ok).toBe(false);
  });

  it("can disable a rule", () => {
    expect(lintCopy("We leverage it.", { disable: ["leverage-verb"] }).issues).toEqual([]);
  });
});

describe("autofixDashes", () => {
  it("replaces dash punctuation with commas", () => {
    expect(autofixDashes("Fast \u2014 and cheap")).toBe("Fast, and cheap");
    expect(lintCopy(autofixDashes("A \u2014 B \u2013 C -- D")).ok).toBe(true);
  });
});

describe("segment checks", () => {
  const seg = SegmentMessaging.parse({
    segment: "example",
    persona: "Head of Ad Ops",
    pain: ["too many resellers"],
    offer: "a 20 minute audit",
    cta: "worth a call?",
    avoid: ["AI-powered"],
    limits: { maxWords: 50, maxSubjectChars: 40 },
  });
  it("adds the segment avoid list as blocking rules", () => {
    const r = checkDraft("Our AI-powered audit finds gaps.", seg);
    expect(r.ok).toBe(false);
    expect(r.issues[0].rule).toBe("segment-avoid-1");
  });
});
