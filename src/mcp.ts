#!/usr/bin/env node
import { startMcpServer } from "./mcp-server.js";

startMcpServer().catch((err) => {
  process.stderr.write(
    `[localbook-mcp] Fatal startup error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`
  );
  process.exit(1);
});
