import { describe, expect, it } from "vitest";
import { stripQuoted, triageReplies, triageReply } from "../src/core/replies.js";
import { pipelineReport, type Deal } from "../src/core/pipeline.js";

const cat = (body: string) => triageReply({ id: "1", body }).category;

describe("reply triage", () => {
  it("labels common replies", () => {
    expect(cat("I'm out of the office until March 3rd with limited access to email.")).toBe("out_of_office");
    expect(cat("Please remove me from your list.")).toBe("unsubscribe");
    expect(cat("Not interested right now, maybe next quarter.")).toBe("not_now");
    expect(cat("No thanks, not a fit for us.")).toBe("not_interested");
    expect(cat("You should talk to sam@example.com, she handles this.")).toBe("referral");
    expect(cat("Sure, send me some times for next week.")).toBe("meeting");
    expect(cat("How much does this cost per seat?")).toBe("pricing_question");
    expect(cat("We already use another vendor for this.")).toBe("using_alternative");
    expect(cat("Sounds interesting, tell me more.")).toBe("interested");
    expect(cat("Which regions do you cover?")).toBe("question");
    expect(cat("ok")).toBe("unclear");
  });

  it("extracts referral emails and return dates", () => {
    expect(triageReply({ id: "1", body: "Please reach out to sam@example.com" }).referral_email).toBe("sam@example.com");
    expect(triageReply({ id: "1", body: "Out of office until March 3rd." }).return_date).toBe("March 3rd");
  });

  it("ignores the quoted thread", () => {
    const body = "Sounds interesting, tell me more.\n\nOn Mon, Dec 1, 2026 at 9:00 AM Someone <a@example.com> wrote:\n> please unsubscribe if not relevant";
    expect(stripQuoted(body)).toBe("Sounds interesting, tell me more.");
    expect(cat(body)).toBe("interested");
  });

  it("counts and surfaces urgent replies", () => {
    const out = triageReplies([
      { id: "a", body: "Let's chat Tuesday" },
      { id: "b", body: "unsubscribe" },
    ]);
    expect(out.counts).toEqual({ meeting: 1, unsubscribe: 1 });
    expect(out.urgent.map((u) => u.id)).toEqual(["a"]);
  });
});

describe("pipeline report", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const deals: Deal[] = [
    { deal: "A", segment: "s1", stage: "meeting", amount: 10000, last_activity_at: "2026-11-28" },
    { deal: "B", segment: "s1", stage: "proposal", amount: 20000, last_activity_at: "2026-10-01" },
    { deal: "C", segment: "s2", stage: "won", amount: 5000 },
    { deal: "D", segment: "s2", stage: "lost", amount: 8000 },
    { deal: "E", segment: "s2", stage: "contacted", amount: 1000, last_activity_at: "2026-11-30" },
    { deal: "F", segment: "s2", stage: "negotiation", amount: 1 },
  ];
  const r = pipelineReport(deals, undefined, now);

  it("totals open and weighted pipeline", () => {
    expect(r.totals.open).toBe(3);
    expect(r.totals.open_amount).toBe(31000);
    expect(r.totals.weighted).toBe(2000 + 10000 + 50);
    expect(r.totals.won_amount).toBe(5000);
  });

  it("flags stale deals and unknown stages", () => {
    expect(r.stale.map((d) => d.deal)).toEqual(["B"]);
    expect(r.unknownStages).toEqual(["negotiation"]);
  });

  it("computes stage-to-stage conversion", () => {
    const first = r.conversion[0];
    expect(first.from).toBe("lead");
    expect(first.reached).toBe(5); // 4 non-lost known deals + 1 lost
    const toProposal = r.conversion.find((c) => c.to === "proposal")!;
    expect(toProposal.reached).toBe(3); // A, B, C
    expect(toProposal.advanced).toBe(2); // B, C
  });
});
