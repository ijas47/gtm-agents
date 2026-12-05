import { defineTool } from "eve/tools";
import { z } from "zod";
import { adapterStatus } from "../../src/adapters/index.js";

export default defineTool({
  description: "Show which data sources are configured (treg, Apollo, Clay, GitHub token, account feed). Call this first so you know what will be skipped.",
  inputSchema: z.object({}),
  async execute() {
    return {
      ...adapterStatus(),
      accounts_feed: Boolean(process.env.ACCOUNTS_CSV_URL),
      slack_digest: Boolean(process.env.GTM_DIGEST_SLACK_CHANNEL && process.env.SLACK_BOT_TOKEN),
    };
  },
});
