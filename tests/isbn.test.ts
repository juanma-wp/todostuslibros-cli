import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  findSearchResultByIsbn,
  parseSearchHtml,
  TodosTusLibrosAdapter,
} from "../src/adapters/todostuslibros/index.js";
import { PoliteHttpClient } from "../src/core/http.js";
import { isbnsEquivalent, normalizeIsbn, toIsbn13 } from "../src/core/isbn.js";
import { CliError } from "../src/core/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => readFileSync(join(__dirname, "fixtures", name), "utf8");

test("normalizeIsbn rejects bad check digits and accepts valid ISBN-10/13", () => {
  assert.equal(normalizeIsbn("9788420412146"), "9788420412146");
  assert.equal(normalizeIsbn("978-84-204-1214-6"), "9788420412146");
  assert.equal(normalizeIsbn("8420412147"), "8420412147");
  assert.equal(normalizeIsbn("0-9752298-0-X"), "097522980X");

  assert.throws(() => normalizeIsbn("9788420412140"), (err: unknown) => {
    return err instanceof CliError && err.code === "INVALID_ISBN";
  });
  assert.throws(() => normalizeIsbn("8420412140"), (err: unknown) => {
    return err instanceof CliError && err.code === "INVALID_ISBN";
  });
});

test("ISBN-10 and ISBN-13 forms of the same book compare as equivalent", () => {
  assert.equal(toIsbn13("8420412147"), "9788420412146");
  assert.equal(isbnsEquivalent("8420412147", "9788420412146"), true);
  assert.equal(isbnsEquivalent("9788420412146", "9788423671328"), false);
});

test("ISBN search matching throws NOT_FOUND instead of falling back to results[0]", () => {
  const html = fixture("search-don-quijote.html");
  const parsed = parseSearchHtml(html, "9788420412146", 12);

  assert.ok(parsed.results.length > 0, "expected search fixture to contain results");
  assert.notEqual(parsed.results[0]?.isbn, "9788420412146");

  assert.throws(() => findSearchResultByIsbn(parsed.results, "9788420412146"), (err: unknown) => {
    return err instanceof CliError && err.code === "NOT_FOUND";
  });

  const firstIsbn = parsed.results[0]!.isbn;
  const matched = findSearchResultByIsbn(parsed.results, firstIsbn);
  assert.equal(matched.isbn, firstIsbn);
});

test("getByIsbn and getStock throw NOT_FOUND when search results contain a different ISBN", async () => {
  const searchHtml = fixture("search-don-quijote.html");
  const http = {
    fetchHtml: async (url: string) => {
      if (url.includes("/libros/")) {
        throw new Error(`unexpected detail fetch for mismatched ISBN: ${url}`);
      }
      return {
        html: searchHtml,
        finalUrl: url,
        status: 200,
        cookies: "",
        csrfToken: null,
        fromCache: true,
      };
    },
  } as unknown as PoliteHttpClient;

  const adapter = new TodosTusLibrosAdapter(http);

  await assert.rejects(() => adapter.getByIsbn("9788420412146"), (err: unknown) => {
    return err instanceof CliError && err.code === "NOT_FOUND";
  });
  await assert.rejects(() => adapter.getStock("9788420412146", { postalCode: "30001" }), (err: unknown) => {
    return err instanceof CliError && err.code === "NOT_FOUND";
  });
  await assert.rejects(() => adapter.getByIsbn("9788420412140"), (err: unknown) => {
    return err instanceof CliError && err.code === "INVALID_ISBN";
  });
  await assert.rejects(() => adapter.getStock("8420412140"), (err: unknown) => {
    return err instanceof CliError && err.code === "INVALID_ISBN";
  });
});
