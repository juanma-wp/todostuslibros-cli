import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { CliError } from "./types.js";

export const CLI_VERSION = "0.1.0";
export const USER_AGENT = `localbook/${CLI_VERSION} (+https://github.com/juanmaguitar/localbook)`;
export const MIN_RATE_LIMIT_MS = 1000;

export const DEFAULT_CACHE_HTML_MS = 60 * 60 * 1000; // 1 hour
export const DEFAULT_CACHE_STOCK_MS = 15 * 60 * 1000; // 15 minutes

export interface HttpClientOptions {
  cacheDir?: string;
  rateLimitMs?: number;
  timeoutMs?: number;
}

export interface HtmlResponse {
  html: string;
  finalUrl: string;
  status: number;
  cookies: string;
  csrfToken: string | null;
  fromCache: boolean;
}

export interface JsonResponse<T> {
  data: T;
  status: number;
  fromCache: boolean;
}

interface CacheEnvelope<T> {
  savedAt: number;
  ttlMs: number;
  payload: T;
}

export function defaultCacheDir(): string {
  const override = process.env.LOCALBOOK_CACHE_DIR;
  if (override) return override;
  const xdg = process.env.XDG_CACHE_HOME;
  if (xdg) return join(xdg, "localbook");
  return join(homedir(), ".cache", "localbook");
}

export class PoliteHttpClient {
  public readonly cacheDir: string;
  public readonly rateLimitMs: number;
  public readonly timeoutMs: number;
  private lastRequestAt = 0;

  constructor(options: HttpClientOptions = {}) {
    const envCache = process.env.LOCALBOOK_CACHE_DIR;
    this.cacheDir = options.cacheDir || envCache || defaultCacheDir();

    const envRate = process.env.LOCALBOOK_RATE_LIMIT_MS
      ? Number(process.env.LOCALBOOK_RATE_LIMIT_MS)
      : undefined;
    const requestedRate = options.rateLimitMs ?? (Number.isFinite(envRate) ? envRate! : MIN_RATE_LIMIT_MS);
    this.rateLimitMs = Math.max(MIN_RATE_LIMIT_MS, requestedRate);

    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  private cacheFilePath(key: string): string {
    const hash = createHash("sha256").update(key).digest("hex");
    return join(this.cacheDir, `${hash}.json`);
  }

  private async readCache<T>(key: string): Promise<T | null> {
    try {
      const raw = await readFile(this.cacheFilePath(key), "utf8");
      const envelope = JSON.parse(raw) as CacheEnvelope<T>;
      if (Date.now() - envelope.savedAt <= envelope.ttlMs) {
        return envelope.payload;
      }
      return null;
    } catch {
      return null;
    }
  }

  private async writeCache<T>(key: string, payload: T, ttlMs: number): Promise<void> {
    try {
      await mkdir(this.cacheDir, { recursive: true });
      const envelope: CacheEnvelope<T> = {
        savedAt: Date.now(),
        ttlMs,
        payload,
      };
      await writeFile(this.cacheFilePath(key), JSON.stringify(envelope), "utf8");
    } catch {
      // Cache write failure is non-fatal
    }
  }

  private async waitForRateLimit(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequestAt;
    if (this.lastRequestAt > 0 && elapsed < this.rateLimitMs) {
      await new Promise((resolve) => setTimeout(resolve, this.rateLimitMs - elapsed));
    }
    this.lastRequestAt = Date.now();
  }

  private extractCookies(headers: Headers): string {
    const setCookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : headers.get("set-cookie")
          ? [headers.get("set-cookie")!]
          : [];
    return setCookies
      .map((cookie) => cookie.split(";")[0]?.trim())
      .filter(Boolean)
      .join("; ");
  }

  private extractCsrfToken(html: string): string | null {
    const match = html.match(/<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i);
    return match?.[1] ?? null;
  }

  async fetchHtml(
    url: string,
    options: { noCache?: boolean; ttlMs?: number; requireSession?: boolean } = {}
  ): Promise<HtmlResponse> {
    const cacheKey = `GET:${url}`;
    const useCache = !options.noCache && !options.requireSession;

    if (useCache) {
      const cached = await this.readCache<{ html: string; finalUrl: string; status: number }>(cacheKey);
      if (cached) {
        return {
          ...cached,
          cookies: "",
          csrfToken: this.extractCsrfToken(cached.html),
          fromCache: true,
        };
      }
    }

    await this.waitForRateLimit();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "es-ES,es;q=0.9",
        },
      });

      const html = await res.text();
      if (!res.ok) {
        throw new CliError("HTTP_ERROR", `HTTP ${res.status} while fetching ${url}`, {
          statusCode: res.status,
          details: { url },
        });
      }

      const payload = { html, finalUrl: res.url || url, status: res.status };
      await this.writeCache(cacheKey, payload, options.ttlMs ?? DEFAULT_CACHE_HTML_MS);

      return {
        ...payload,
        cookies: this.extractCookies(res.headers),
        csrfToken: this.extractCsrfToken(html),
        fromCache: false,
      };
    } catch (err) {
      if (err instanceof CliError) throw err;
      throw new CliError(
        "NETWORK_ERROR",
        `Could not connect to ${url}: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err, details: { url } }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async postJsonCached<T>(
    url: string,
    body: Record<string, unknown>,
    options: {
      cacheKey: string;
      noCache?: boolean;
      ttlMs?: number;
      getSession: () => Promise<{ cookies: string; csrfToken: string; referer: string }>;
    }
  ): Promise<JsonResponse<T>> {
    if (!options.noCache) {
      const cached = await this.readCache<{ data: T; status: number }>(options.cacheKey);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }

    const session = await options.getSession();
    if (!session.csrfToken) {
      throw new CliError("CSRF_ERROR", "CSRF token was not found on the book page.");
    }

    await this.waitForRateLimit();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Accept-Language": "es-ES,es;q=0.9",
          "X-CSRF-TOKEN": session.csrfToken,
          "X-Requested-With": "XMLHttpRequest",
          Cookie: session.cookies,
          Referer: session.referer,
        },
        body: JSON.stringify(body),
      });

      const text = await res.text();
      if (!res.ok) {
        throw new CliError("HTTP_ERROR", `HTTP ${res.status} while fetching ${url}`, {
          statusCode: res.status,
          details: { url, bodyPreview: text.slice(0, 200) },
        });
      }

      let data: T;
      try {
        data = JSON.parse(text) as T;
      } catch (parseErr) {
        throw new CliError("PARSE_ERROR", `Invalid JSON response from ${url}`, {
          cause: parseErr,
        });
      }

      const payload = { data, status: res.status };
      await this.writeCache(options.cacheKey, payload, options.ttlMs ?? DEFAULT_CACHE_STOCK_MS);
      return { ...payload, fromCache: false };
    } catch (err) {
      if (err instanceof CliError) throw err;
      throw new CliError(
        "NETWORK_ERROR",
        `Network error while fetching ${url}: ${err instanceof Error ? err.message : String(err)}`,
        { cause: err, details: { url } }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async checkCacheStatus(): Promise<{ dir: string; writable: boolean; entries: number }> {
    try {
      await mkdir(this.cacheDir, { recursive: true });
      const probe = join(this.cacheDir, ".probe");
      await writeFile(probe, "ok", "utf8");
      const files = await readdir(this.cacheDir);
      let entries = 0;
      for (const f of files) {
        if (f.endsWith(".json")) {
          const s = await stat(join(this.cacheDir, f)).catch(() => null);
          if (s?.isFile()) entries++;
        }
      }
      return { dir: this.cacheDir, writable: true, entries };
    } catch {
      return { dir: this.cacheDir, writable: false, entries: 0 };
    }
  }
}
