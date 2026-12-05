import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const serverPath = join(__dirname, "..", "dist", "mcp", "server.js");

describe("MCP server (built)", () => {
  it("starts over stdio, lists its tools and answers a lint call", async () => {
    expect(existsSync(serverPath), "run `npm run build` first").toBe(true);
    const client = new Client({ name: "test", version: "0.0.0" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverPath], env: { PATH: process.env.PATH ?? "" } }));
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(
      ["company_teardown", "enrich_company", "find_email", "find_people", "gtm_plan", "gtm_status", "lint_copy", "messaging_brief", "pipeline_report", "push_to_clay", "score_accounts", "triage_replies"].sort(),
    );
    const res: any = await client.callTool({ name: "lint_copy", arguments: { text: "Let's delve in \u2014 now." } });
    expect(res.content[0].text).toMatch(/^BLOCKED/);
    const status: any = await client.callTool({ name: "gtm_status", arguments: {} });
    expect(status.content[0].text).toContain('"treg": false');
    await client.close();
  }, 20000);
});
