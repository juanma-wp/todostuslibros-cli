import type {
  BookDetail,
  BookstoreSearchResult,
  SearchResult,
  SourceDoctorReport,
  SourceInfo,
  StockResult,
} from "../core/types.js";

export type AdapterCapability = "search" | "isbn" | "stock" | "bookstores";

export interface AdapterCapabilities {
  search: boolean;
  isbn: boolean;
  stock: boolean;
  bookstores: boolean;
}

export interface SearchOptions {
  limit?: number;
  noCache?: boolean;
}

export interface IsbnLookupOptions {
  noCache?: boolean;
}

export interface StockOptions {
  postalCode?: string;
  city?: string;
  province?: string;
  strictPostalCode?: boolean;
  limit?: number;
  noCache?: boolean;
}

export interface BookstoreListOptions {
  postalCode?: string;
  city?: string;
  province?: string;
  name?: string;
  limit?: number;
  noCache?: boolean;
}

export interface BookstoreAdapter {
  id: string;
  name: string;
  homepage: string;
  countries: string[];
  capabilities: AdapterCapabilities;
  search?(query: string, options?: SearchOptions): Promise<SearchResult>;
  getByIsbn?(isbn: string, options?: IsbnLookupOptions): Promise<{ book: BookDetail; fromCache: boolean }>;
  getStock?(isbn: string, options?: StockOptions): Promise<StockResult>;
  listBookstores?(options?: BookstoreListOptions): Promise<BookstoreSearchResult>;
  doctor?(): Promise<SourceDoctorReport>;
  /** When set, `--source all` with a postal code only queries adapters that return true. */
  coversPostalCode?(postalCode: string): boolean;
}

export function toSourceInfo(adapter: BookstoreAdapter): SourceInfo {
  return {
    id: adapter.id,
    name: adapter.name,
    countries: [...adapter.countries],
    homepage: adapter.homepage,
    capabilities: { ...adapter.capabilities },
  };
}
