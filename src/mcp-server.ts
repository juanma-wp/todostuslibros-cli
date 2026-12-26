import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CLI_VERSION } from "./core/http.js";
import {
  checkBookStock,
  findBookstores,
  getBookByIsbn,
  listSources,
  runDoctor,
  searchBooks,
} from "./core/query.js";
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

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "localbook",
    version: CLI_VERSION,
  });

  server.registerTool(
    "search_books",
    {
      title: "Search books in local bookstores",
      description:
        "Search books by title, author, keyword, or ISBN across registered local bookstore sources. Read-only.",
      inputSchema: {
        query: z.string().min(1).describe("Search query (title, author, keywords, or ISBN)"),
        source: z
          .string()
          .optional()
          .describe("Source adapter id, or 'all' to query every source that supports search (default)"),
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
    async ({ query, source, limit }) => {
      try {
        const result = await searchBooks(query, { source, limit });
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
        "Fetch full book metadata (title, authors, publisher, price, synopsis, availability, and buy/reserve URL) by ISBN-10 or ISBN-13.",
      inputSchema: {
        isbn: z.string().min(10).describe("ISBN-10 or ISBN-13 (hyphens allowed)"),
        source: z.string().optional().describe("Source adapter id, or 'all' (default)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ isbn, source }) => {
      try {
        const result = await getBookByIsbn(isbn, { source });
        return okJson(result);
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
        "Check availability of a book by ISBN in independent bookstores, optionally filtered by postal code, city, or province.",
      inputSchema: {
        isbn: z.string().min(10).describe("ISBN-10 or ISBN-13 (hyphens allowed)"),
        source: z.string().optional().describe("Source adapter id, or 'all' (default)"),
        postalCode: z.string().optional().describe("Postal code used to rank nearby bookstores"),
        city: z.string().optional().describe("City/municipality filter"),
        province: z.string().optional().describe("Province or region filter"),
        strictPostalCode: z
          .boolean()
          .optional()
          .describe("If true, return only bookstores matching the exact postal code"),
        limit: z.number().int().min(1).optional().describe("Maximum number of stock entries to return"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ isbn, source, postalCode, city, province, strictPostalCode, limit }) => {
      try {
        const result = await checkBookStock(isbn, {
          source,
          postalCode,
          city,
          province,
          strictPostalCode,
          limit,
        });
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
        "Search directories of independent bookstores by postal code, province, city, or bookstore name.",
      inputSchema: {
        source: z.string().optional().describe("Source adapter id, or 'all' (default)"),
        postalCode: z.string().optional().describe("Postal code (resolved by the source adapter)"),
        city: z.string().optional().describe("City/municipality filter"),
        province: z.string().optional().describe("Province or region filter"),
        name: z.string().optional().describe("Bookstore name query"),
        limit: z.number().int().min(1).optional().describe("Maximum number of bookstores to return"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ source, postalCode, city, province, name, limit }) => {
      try {
        const result = await findBookstores({
          source,
          postalCode,
          city,
          province,
          name,
          limit,
        });
        return okJson(result);
      } catch (err) {
        return errJson(err);
      }
    }
  );

  server.registerTool(
    "list_sources",
    {
      title: "List registered bookstore sources",
      description: "List registered source adapters with id, name, countries, homepage, and capabilities.",
      inputSchema: {},
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => {
      try {
        return okJson(listSources());
      } catch (err) {
        return errJson(err);
      }
    }
  );

  server.registerTool(
    "doctor",
    {
      title: "Check source connectivity and selectors",
      description:
        "Check connectivity and HTML selectors for registered sources, plus local disk cache and rate limit settings.",
      inputSchema: {
        source: z.string().optional().describe("Source adapter id, or 'all' (default)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ source }) => {
      try {
        const report = await runDoctor({ source });
        return okJson(report);
      } catch (err) {
        return errJson(err);
      }
    }
  );

  return server;
}

export async function startMcpServer(): Promise<void> {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
