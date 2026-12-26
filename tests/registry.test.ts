import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { AdapterRegistry, defaultRegistry } from "../src/adapters/registry.js";
import type { BookstoreAdapter } from "../src/adapters/types.js";
import { listSources, searchBooks } from "../src/core/query.js";
import { CliError } from "../src/core/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..");

function fakeAdapter(overrides: Partial<BookstoreAdapter> & Pick<BookstoreAdapter, "id">): BookstoreAdapter {
  return {
    name: overrides.name ?? overrides.id,
    homepage: overrides.homepage ?? `https://example.test/${overrides.id}`,
    countries: overrides.countries ?? ["ES"],
    capabilities: overrides.capabilities ?? {
      search: true,
      isbn: true,
      stock: true,
      bookstores: true,
    },
    coversPostalCode: overrides.coversPostalCode ?? ((postalCode: string) => /^\d{5}$/.test(postalCode)),
    search: overrides.search,
    getByIsbn: overrides.getByIsbn,
    getStock: overrides.getStock,
    listBookstores: overrides.listBookstores,
    doctor: overrides.doctor,
    ...overrides,
  };
}

test("registry resolves all, a valid id, and unknown ids as UNKNOWN_SOURCE", () => {
  const all = defaultRegistry.resolve({ source: "all", capability: "search" });
  assert.ok(all.length >= 1);
  assert.ok(all.every((adapter) => adapter.capabilities.search));

  const one = defaultRegistry.resolve({ source: "todostuslibros", capability: "isbn" });
  assert.equal(one.length, 1);
  assert.equal(one[0]?.id, "todostuslibros");

  assert.throws(() => defaultRegistry.resolve({ source: "missing-source", capability: "search" }), (err: unknown) => {
    return (
      err instanceof CliError &&
      err.code === "UNKNOWN_SOURCE" &&
      Array.isArray(err.details?.validIds) &&
      (err.details?.validIds as string[]).includes("todostuslibros")
    );
  });
});

test("sources output lists registered adapters with capabilities", () => {
  const listed = listSources();
  assert.equal(listed.count, listed.sources.length);
  const source = listed.sources.find((item) => item.id === "todostuslibros");
  assert.ok(source);
  assert.equal(source?.name, "TodosTusLibros");
  assert.deepEqual(source?.countries, ["ES"]);
  assert.equal(source?.homepage, "https://www.todostuslibros.com");
  assert.deepEqual(source?.capabilities, {
    search: true,
    isbn: true,
    stock: true,
    bookstores: true,
  });
});

test("fan-out keeps successful source results when another source fails", async () => {
  const ok = fakeAdapter({
    id: "ok-source",
    search: async (query) => ({
      source: "ok-source",
      query,
      totalEstimate: 1,
      totalText: "1 result",
      count: 1,
      fromCache: true,
      results: [
        {
          source: "ok-source",
          title: "Fake Book",
          authors: ["Author"],
          publisher: "Pub",
          isbn: "9788420412146",
          isbnFormatted: "978-84-204-1214-6",
          price: 10,
          currency: "EUR",
          priceText: "10,00 €",
          availability: "Available",
          coverUrl: null,
          url: "https://example.test/book",
        },
      ],
    }),
  });
  const failing = fakeAdapter({
    id: "fail-source",
    search: async () => {
      throw new CliError("NETWORK_ERROR", "simulated source failure");
    },
  });
  const registry = new AdapterRegistry([ok, failing]);

  const res = await searchBooks("don quijote", { source: "all", limit: 5 }, registry);
  assert.equal(res.source, "all");
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0]?.source, "ok-source");
  assert.equal(res.results[0]?.title, "Fake Book");
  assert.equal(res.errors?.length, 1);
  assert.equal(res.errors?.[0]?.source, "fail-source");
  assert.equal(res.errors?.[0]?.error.code, "NETWORK_ERROR");
});

test("CLI accepts --cp as an alias for --postal-code", () => {
  const help = spawnSync("npx", ["tsx", "src/cli.ts", "stock", "--help"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--postal-code/);
  assert.match(help.stdout, /--cp/);

  const invalidIsbn = spawnSync(
    "npx",
    ["tsx", "src/cli.ts", "stock", "9788420412140", "--cp", "30001", "--json"],
    { cwd: repoRoot, encoding: "utf8" }
  );
  assert.notEqual(invalidIsbn.status, 0);
  assert.match(invalidIsbn.stderr, /INVALID_ISBN/);
  assert.doesNotMatch(invalidIsbn.stderr, /unknown option/i);
});

test("CLI sources --json lists todostuslibros", () => {
  const res = spawnSync("npx", ["tsx", "src/cli.ts", "sources", "--json"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.equal(res.status, 0, res.stderr);
  const payload = JSON.parse(res.stdout) as { sources: Array<{ id: string }> };
  assert.ok(payload.sources.some((source) => source.id === "todostuslibros"));
});

test("CLI unknown source exits with UNKNOWN_SOURCE", () => {
  const res = spawnSync(
    "npx",
    ["tsx", "src/cli.ts", "search", "don quijote", "--source", "nope", "--json"],
    { cwd: repoRoot, encoding: "utf8" }
  );
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /UNKNOWN_SOURCE/);
  assert.match(res.stderr, /todostuslibros/);
});
