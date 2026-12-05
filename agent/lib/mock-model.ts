import { mockModel } from "eve/evals";

// A scripted stand-in for a real model, used only when GTM_AGENTS_MOCK_MODEL=1
// (the evals and local smoke tests). It never writes copy. A message shaped like
//   /tool <tool_name> {"json":"input"}
// makes it call that tool once, then reply with the tool's JSON output.
// Any other message gets a fixed reply, so nothing here pretends to be the real agent.
export const scriptedModel = mockModel({
  modelId: "gtm-agents-script",
  provider: "gtm-agents-fixtures",
  respond: ({ lastUserMessage, toolResults }) => {
    if (toolResults.length > 0) return JSON.stringify(toolResults[toolResults.length - 1]?.output ?? null);
    const m = String(lastUserMessage ?? "").match(/^\/tool\s+([a-z_]+)\s*([\s\S]*)$/);
    if (!m) return "Mock model: send /tool <name> <json input> to call a tool.";
    const input = m[2].trim() ? JSON.parse(m[2]) : {};
    return { toolCalls: [{ name: m[1], input }] };
  },
});
