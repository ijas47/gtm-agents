import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { TregClient } from "../../src/adapters/treg.js";

export default defineTool({
  description: "Find and verify one work email through treg. Verification runs in the same call. Only verified=true may go into a sequence.",
  inputSchema: z.object({ domain: z.string().min(3), full_name: z.string().min(2) }),
  approval: { request: once(), prompt: ({ input }) => `Allow paid email lookups this session (first: ${input.full_name} at ${input.domain})?` },
  async execute({ domain, full_name }) {
    const treg = new TregClient();
    const result = await treg.findEmail({ domain, full_name });
    return { result, spend: treg.summary() };
  },
});
