#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { TodosTusLibrosAdapter } from "./adapters/todostuslibros.js";
import { CLI_VERSION } from "./core/http.js";
import { CliError } from "./core/types.js";

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

function okJson(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errJson(err: unknown) {
  const payload =
    err instanceof CliError
      ? err.toJSON()
      : {
          error: {
            code: "INTERNAL_ERROR",
            message: err instanceof Error ? err.message : String(err),
          },
        };
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

const adapter = new TodosTusLibrosAdapter();

const server = new McpServer({
  name: "todostuslibros",
  version: CLI_VERSION,
});

server.registerTool(
  "search_books",
  {
    title: "Search books on TodosTusLibros",
    description:
      "Search books by title, author, keyword, or ISBN on TodosTusLibros.com (Spanish independent bookstores network). Read-only.",
    inputSchema: {
      query: z.string().min(1).describe("Search query (title, author, keywords, or ISBN)"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
        .describe("Maximum number of results to return (default 10, max 50)"),
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  async ({ query, limit }) => {
    try {
      const result = await adapter.search(query, { limit });
      return okJson(result);
    } catch (err) {
      return errJson(err);
    }
  }
);

server.registerTool(
  "get_book_by_isbn",
  {
    title: "Get book details by ISBN",
    description:
      "Fetch full book metadata (title, authors, publisher, EUR price, synopsis, availability, and buy/reserve URL) by ISBN-10 or ISBN-13.",
    inputSchema: {
      isbn: z.string().min(10).describe("ISBN-10 or ISBN-13 (hyphens allowed)"),
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  async ({ isbn }) => {
    try {
      const { book, fromCache } = await adapter.getByIsbn(isbn);
      return okJson({ source: "todostuslibros", fromCache, book });
    } catch (err) {
      return errJson(err);
    }
  }
);

server.registerTool(
  "check_book_stock",
  {
    title: "Check physical bookstore stock",
    description:
      "Check real-time availability of a book by ISBN across Spanish independent bookstores, optionally filtered/ordered by postal code (cp), city (ciudad), or province (provincia).",
    inputSchema: {
      isbn: z.string().min(10).describe("ISBN-10 or ISBN-13 (hyphens allowed)"),
      cp: z.string().optional().describe("5-digit Spanish postal code (e.g. '30001')"),
      ciudad: z.string().optional().describe("City/municipality filter (e.g. 'Murcia')"),
      provincia: z.string().optional().describe("Province filter (e.g. 'Murcia')"),
      strictCp: z
        .boolean()
        .optional()
        .describe("If true, return only bookstores matching the exact postal code"),
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  async ({ isbn, cp, ciudad, provincia, strictCp }) => {
    try {
      const result = await adapter.getStock(isbn, { cp, ciudad, provincia, strictCp });
      return okJson(result);
    } catch (err) {
      return errJson(err);
    }
  }
);

server.registerTool(
  "find_bookstores",
  {
    title: "Find independent bookstores",
    description:
      "Search the TodosTusLibros.com directory of independent bookstores in Spain by postal code, city, province, or bookstore name.",
    inputSchema: {
      cp: z.string().optional().describe("5-digit Spanish postal code (resolves to province)"),
      ciudad: z.string().optional().describe("City/municipality filter"),
      provincia: z.string().optional().describe("Province name filter"),
      name: z.string().optional().describe("Bookstore name query"),
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  async ({ cp, ciudad, provincia, name }) => {
    try {
      const result = await adapter.findBookstores({
        cp,
        ciudad,
        provincia,
        query: name,
      });
      return okJson(result);
    } catch (err) {
      return errJson(err);
    }
  }
);

server.registerTool(
  "doctor",
  {
    title: "Check TodosTusLibros connectivity and cache",
    description:
      "Check connectivity to TodosTusLibros.com, local disk cache status, rate limit settings, and runtime versions.",
    inputSchema: {},
    annotations: READ_ONLY_ANNOTATIONS,
  },
  async () => {
    try {
      const report = await adapter.doctor();
      return okJson(report);
    } catch (err) {
      return errJson(err);
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(
    `[ttl-mcp] Fatal startup error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`
  );
  process.exit(1);
});
