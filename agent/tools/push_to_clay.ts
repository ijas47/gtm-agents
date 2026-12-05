import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";
import { ClayClient } from "../../src/adapters/clay.js";

export default defineTool({
  description: "Send rows to a Clay table through its webhook source (CLAY_WEBHOOK_URL). This writes to an outside system, so a person approves every call.",
  inputSchema: z.object({ rows: z.array(z.record(z.unknown())).min(1).max(500) }),
  approval: {
    request: always(),
    prompt: ({ input }) => `Send ${input.rows.length} row(s) to the Clay table?`,
  },
  async execute({ rows }) {
    return new ClayClient().pushRows(rows);
  },
});
