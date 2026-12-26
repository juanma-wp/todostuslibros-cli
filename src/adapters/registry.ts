import { CliError } from "../core/types.js";
import type { SourceInfo } from "../core/types.js";
import { todostuslibrosAdapter } from "./todostuslibros/index.js";
import { toSourceInfo, type AdapterCapability, type BookstoreAdapter } from "./types.js";

export class AdapterRegistry {
  private readonly adapters: BookstoreAdapter[];

  constructor(adapters: BookstoreAdapter[]) {
    this.adapters = [...adapters];
  }

  list(): BookstoreAdapter[] {
    return [...this.adapters];
  }

  listInfo(): SourceInfo[] {
    return this.adapters.map(toSourceInfo);
  }

  ids(): string[] {
    return this.adapters.map((adapter) => adapter.id);
  }

  get(id: string): BookstoreAdapter {
    const adapter = this.adapters.find((item) => item.id === id);
    if (!adapter) {
      throw unknownSourceError(id, this.ids());
    }
    return adapter;
  }

  resolveSources(source?: string): BookstoreAdapter[] {
    const requested = (source ?? "all").trim() || "all";
    if (requested === "all") return this.list();
    return [this.get(requested)];
  }

  resolve(options: {
    source?: string;
    capability: AdapterCapability;
    postalCode?: string;
  }): BookstoreAdapter[] {
    const source = (options.source ?? "all").trim() || "all";
    const validIds = this.ids();

    let selected: BookstoreAdapter[];
    if (source === "all") {
      selected = this.adapters.filter((adapter) => adapter.capabilities[options.capability]);
    } else {
      const adapter = this.adapters.find((item) => item.id === source);
      if (!adapter) {
        throw unknownSourceError(source, validIds);
      }
      if (!adapter.capabilities[options.capability]) {
        throw new CliError(
          "INVALID_ARGUMENT",
          `Source "${source}" does not support ${options.capability}.`,
          { details: { source, capability: options.capability, validIds } }
        );
      }
      selected = [adapter];
    }

    if (options.postalCode) {
      selected = selected.filter((adapter) => adapterCoversPostalCode(adapter, options.postalCode!));
    }

    if (selected.length === 0) {
      throw new CliError(
        "INVALID_ARGUMENT",
        options.postalCode
          ? `No registered source covers postal code "${options.postalCode}" for ${options.capability}.`
          : `No registered source supports ${options.capability}.`,
        {
          details: {
            source,
            capability: options.capability,
            postalCode: options.postalCode ?? null,
            validIds,
          },
        }
      );
    }

    return selected;
  }
}

export function unknownSourceError(id: string, validIds: string[]): CliError {
  return new CliError(
    "UNKNOWN_SOURCE",
    `Unknown source "${id}". Valid source ids: ${validIds.join(", ") || "(none)"}.`,
    { details: { source: id, validIds } }
  );
}

function adapterCoversPostalCode(adapter: BookstoreAdapter, postalCode: string): boolean {
  if (adapter.coversPostalCode) return adapter.coversPostalCode(postalCode);
  return adapter.countries.length > 0;
}

export const defaultRegistry = new AdapterRegistry([todostuslibrosAdapter]);
