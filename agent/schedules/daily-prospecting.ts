import { defineSchedule } from "eve/schedules";
import slack from "../channels/slack";
import { dailyAccountRun } from "../lib/gtm";

const PROMPT = [
  "Do the daily run.",
  "Call daily_account_run, write one first-touch draft per returned account from its brief,",
  "lint every draft with lint_copy and the account's segment, rewrite until each passes,",
  "and reply with the digest. Do not push or send anything.",
].join(" ");

// 08:00 every day. Set GTM_DAILY_TIMEZONE (for example "Asia/Kolkata") at build time to pin a local time; UTC otherwise.
export default defineSchedule({
  cron: "0 8 * * *",
  timezone: process.env.GTM_DAILY_TIMEZONE || "UTC",
  async run({ to, waitUntil, appAuth }) {
    const channelId = process.env.GTM_DIGEST_SLACK_CHANNEL;
    if (channelId && process.env.SLACK_BOT_TOKEN) {
      // The agent drafts and lints in a Slack thread, so any approval it needs lands in front of a person.
      waitUntil(to(slack, { channelId }).send(PROMPT, { auth: appAuth }));
      return;
    }
    // No Slack configured: score and enrich without a model and log the summary.
    // Treg lookups only happen when TREG_TOKEN is set, capped by DAILY_MAX_ENRICH.
    const result = await dailyAccountRun({});
    console.info(
      JSON.stringify({
        schedule: "daily-prospecting",
        source: result.source,
        new_rows: result.new_rows,
        tiers: result.tiers,
        accounts: result.accounts.map((a) => ({ domain: a.domain, segment: a.segment, tier: a.tier, score: a.score })),
        treg_spend: result.treg_spend,
        notes: result.notes,
      }),
    );
  },
});
