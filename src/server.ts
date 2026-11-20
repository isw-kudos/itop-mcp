import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { registerTools } from "./tools.js";

const VERSION = "0.1.0"; // x-release-please-version

export async function startServer(): Promise<void> {
  const server = new McpServer({ name: "itop", version: VERSION });
  registerTools(server);
  await server.connect(new StdioServerTransport());
}
