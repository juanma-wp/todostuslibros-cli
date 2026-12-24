import { CliError } from "./types.js";

export interface ProvinceEntry {
  /** TodosTusLibros province_id value from #provinceSelect */
  id: number;
  /** 2-digit Spanish INE / postal code prefix */
  cpPrefix: string;
  /** Canonical display name */
  name: string;
  /** Normalized search aliases */
  aliases: string[];
}

/**
 * Exact mapping from TodosTusLibros /librerias #provinceSelect options
 * to Spanish 2-digit postal code prefixes.
 * Note: Palencia uses province_id=53 on TodosTusLibros while its CP prefix is 34.
 */
export const PROVINCES: readonly ProvinceEntry[] = [
  { id: 1, cpPrefix: "01", name: "Álava", aliases: ["alava", "araba"] },
  { id: 2, cpPrefix: "02", name: "Albacete", aliases: ["albacete"] },
  { id: 3, cpPrefix: "03", name: "Alicante", aliases: ["alicante", "alacant"] },
  { id: 4, cpPrefix: "04", name: "Almería", aliases: ["almeria"] },
  { id: 5, cpPrefix: "05", name: "Ávila", aliases: ["avila"] },
  { id: 6, cpPrefix: "06", name: "Badajoz", aliases: ["badajoz"] },
  { id: 7, cpPrefix: "07", name: "Illes Balears", aliases: ["illes balears", "baleares", "islas baleares", "mallorca", "menorca", "ibiza"] },
  { id: 8, cpPrefix: "08", name: "Barcelona", aliases: ["barcelona"] },
  { id: 9, cpPrefix: "09", name: "Burgos", aliases: ["burgos"] },
  { id: 10, cpPrefix: "10", name: "Cáceres", aliases: ["caceres"] },
  { id: 11, cpPrefix: "11", name: "Cádiz", aliases: ["cadiz"] },
  { id: 12, cpPrefix: "12", name: "Castellón", aliases: ["castellon", "castello"] },
  { id: 13, cpPrefix: "13", name: "Ciudad Real", aliases: ["ciudad real"] },
  { id: 14, cpPrefix: "14", name: "Córdoba", aliases: ["cordoba"] },
  { id: 15, cpPrefix: "15", name: "A Coruña", aliases: ["coruna", "a coruna", "la coruna", "coruna, a"] },
  { id: 16, cpPrefix: "16", name: "Cuenca", aliases: ["cuenca"] },
  { id: 17, cpPrefix: "17", name: "Girona", aliases: ["girona", "gerona"] },
  { id: 18, cpPrefix: "18", name: "Granada", aliases: ["granada"] },
  { id: 19, cpPrefix: "19", name: "Guadalajara", aliases: ["guadalajara"] },
  { id: 20, cpPrefix: "20", name: "Guipúzcoa", aliases: ["guipuzcoa", "gipuzkoa"] },
  { id: 21, cpPrefix: "21", name: "Huelva", aliases: ["huelva"] },
  { id: 22, cpPrefix: "22", name: "Huesca", aliases: ["huesca"] },
  { id: 23, cpPrefix: "23", name: "Jaén", aliases: ["jaen"] },
  { id: 24, cpPrefix: "24", name: "León", aliases: ["leon"] },
  { id: 25, cpPrefix: "25", name: "Lleida", aliases: ["lleida", "lerida"] },
  { id: 26, cpPrefix: "26", name: "La Rioja", aliases: ["la rioja", "rioja", "rioja, la"] },
  { id: 27, cpPrefix: "27", name: "Lugo", aliases: ["lugo"] },
  { id: 28, cpPrefix: "28", name: "Madrid", aliases: ["madrid"] },
  { id: 29, cpPrefix: "29", name: "Málaga", aliases: ["malaga"] },
  { id: 30, cpPrefix: "30", name: "Murcia", aliases: ["murcia", "region de murcia"] },
  { id: 31, cpPrefix: "31", name: "Navarra", aliases: ["navarra", "nafarroa"] },
  { id: 32, cpPrefix: "32", name: "Ourense", aliases: ["ourense", "orense"] },
  { id: 33, cpPrefix: "33", name: "Asturias", aliases: ["asturias", "oviedo"] },
  { id: 53, cpPrefix: "34", name: "Palencia", aliases: ["palencia"] },
  { id: 35, cpPrefix: "35", name: "Las Palmas", aliases: ["las palmas", "palmas", "palmas, las", "gran canaria"] },
  { id: 36, cpPrefix: "36", name: "Pontevedra", aliases: ["pontevedra"] },
  { id: 37, cpPrefix: "37", name: "Salamanca", aliases: ["salamanca"] },
  { id: 38, cpPrefix: "38", name: "Santa Cruz de Tenerife", aliases: ["tenerife", "santa cruz de tenerife"] },
  { id: 39, cpPrefix: "39", name: "Cantabria", aliases: ["cantabria", "santander"] },
  { id: 40, cpPrefix: "40", name: "Segovia", aliases: ["segovia"] },
  { id: 41, cpPrefix: "41", name: "Sevilla", aliases: ["sevilla"] },
  { id: 42, cpPrefix: "42", name: "Soria", aliases: ["soria"] },
  { id: 43, cpPrefix: "43", name: "Tarragona", aliases: ["tarragona"] },
  { id: 44, cpPrefix: "44", name: "Teruel", aliases: ["teruel"] },
  { id: 45, cpPrefix: "45", name: "Toledo", aliases: ["toledo"] },
  { id: 46, cpPrefix: "46", name: "Valencia", aliases: ["valencia", "valencia/valencia"] },
  { id: 47, cpPrefix: "47", name: "Valladolid", aliases: ["valladolid"] },
  { id: 48, cpPrefix: "48", name: "Vizcaya", aliases: ["vizcaya", "bizkaia", "bilbao"] },
  { id: 49, cpPrefix: "49", name: "Zamora", aliases: ["zamora"] },
  { id: 50, cpPrefix: "50", name: "Zaragoza", aliases: ["zaragoza"] },
  { id: 51, cpPrefix: "51", name: "Ceuta", aliases: ["ceuta"] },
  { id: 52, cpPrefix: "52", name: "Melilla", aliases: ["melilla"] },
];

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function normalizePostalCode(cp: string): string {
  const digits = cp.replace(/\D/g, "");
  if (digits.length !== 5) {
    throw new CliError("INVALID_ARGUMENT", `Código postal inválido: "${cp}". Debe tener 5 dígitos (ej. 30001).`, {
      details: { cp },
    });
  }
  return digits;
}

export function findProvinceByPostalCode(cp: string): ProvinceEntry | null {
  const normalized = normalizePostalCode(cp);
  const prefix = normalized.slice(0, 2);
  return PROVINCES.find((p) => p.cpPrefix === prefix) ?? null;
}

export function findProvinceByName(name: string): ProvinceEntry | null {
  const needle = normalizeText(name);
  if (!needle) return null;
  const exact = PROVINCES.find(
    (p) => normalizeText(p.name) === needle || p.aliases.includes(needle)
  );
  if (exact) return exact;
  return (
    PROVINCES.find(
      (p) => normalizeText(p.name).includes(needle) || p.aliases.some((a) => a.includes(needle))
    ) ?? null
  );
}

function isbn10CheckDigitValid(isbn: string): boolean {
  if (!/^[0-9]{9}[0-9X]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = isbn[i]!;
    const value = ch === "X" ? 10 : Number(ch);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

function isbn13CheckDigitValid(isbn: string): boolean {
  if (!/^[0-9]{13}$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) {
    sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return sum % 10 === 0;
}

function isbn13CheckDigit(body12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return String((10 - (sum % 10)) % 10);
}

export function normalizeIsbn(raw: string): string {
  const cleaned = raw.replace(/[^0-9Xx]/g, "").toUpperCase();
  const validLength = cleaned.length === 10 || cleaned.length === 13;
  const validCheckDigit =
    cleaned.length === 10 ? isbn10CheckDigitValid(cleaned) : isbn13CheckDigitValid(cleaned);
  if (!validLength || !validCheckDigit) {
    throw new CliError(
      "INVALID_ISBN",
      `ISBN inválido: "${raw}". Debe contener 10 o 13 dígitos (con o sin guiones) y un dígito de control válido.`,
      { details: { isbn: raw } }
    );
  }
  return cleaned;
}

/** Canonical ISBN-13 form used to compare ISBN-10 and ISBN-13 equivalents. */
export function toIsbn13(normalizedIsbn: string): string {
  if (normalizedIsbn.length === 13) return normalizedIsbn;
  const body = `978${normalizedIsbn.slice(0, 9)}`;
  return `${body}${isbn13CheckDigit(body)}`;
}

export function isbnsEquivalent(a: string, b: string): boolean {
  const left = a.replace(/[^0-9Xx]/g, "").toUpperCase();
  const right = b.replace(/[^0-9Xx]/g, "").toUpperCase();
  if ((left.length !== 10 && left.length !== 13) || (right.length !== 10 && right.length !== 13)) {
    return false;
  }
  return toIsbn13(left) === toIsbn13(right);
}
