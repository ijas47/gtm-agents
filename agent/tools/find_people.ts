import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { findPeopleAnySource } from "../../src/adapters/index.js";

export default defineTool({
  description: "Find people at a company by title through treg people search, falling back to Apollo. Results are directory rows, not verified contacts.",
  inputSchema: z.object({ domain: z.string().min(3), titles: z.array(z.string()).min(1).max(5) }),
  approval: { request: once(), prompt: ({ input }) => `Allow paid people searches this session (first: ${input.domain})?` },
  async execute({ domain, titles }) {
    return findPeopleAnySource({ domain, titles });
  },
});
