import type { ParsedAddress, UnitKind } from "./types";

const STREET_TYPES =
  "street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|way|place|pl|parkway|pkwy|terrace|ter|circle|cir|highway|hwy|trail|trl|square|sq|plaza|plz|alley|aly|loop|row|walk|pike|expressway|expy|crescent|cres|close|grove|gardens|gdns|mews|quay|wharf";

const UNIT_PREFIX =
  "(?:suite|ste\\.?|unit|apt\\.?|apartment|floor|fl\\.?|room|rm\\.?|bldg\\.?|building|#)";

const US_STATE =
  "AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|PR";

const CA_PROVINCE = "AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT";

export function normalizeUnitToken(unit: string | null | undefined): string | null {
  if (!unit) return null;
  const token = unit
    .replace(new RegExp(`^${UNIT_PREFIX}\\s*`, "i"), "")
    .replace(/^#\s*/, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
  return token || null;
}

export function formatUnit(kind: UnitKind, token: string | null): string | null {
  if (!token) return null;
  if (kind === "suite") return `Suite ${token}`;
  if (kind === "apt") return `Apt ${token}`;
  if (kind === "floor") return `Floor ${token}`;
  if (kind === "room") return `Room ${token}`;
  if (kind === "building") return `Building ${token}`;
  return `Unit ${token}`;
}

export function unitsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizeUnitToken(a);
  const right = normalizeUnitToken(b);
  return Boolean(left && right && left === right);
}

export function textHasUnit(text: string | null | undefined, unit: string | null | undefined): boolean {
  const token = normalizeUnitToken(unit);
  if (!text || !token) return false;
  const extracted = extractUnit(text);
  if (extracted.token && extracted.token === token) return true;
  const compact = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return compact.includes(token) && new RegExp(`(?:SUITE|STE|UNIT|APT|APARTMENT|FLOOR|FL|ROOM|RM|#)${token}`).test(compact);
}

export function streetKey(line1: string): string {
  return line1
    .toLowerCase()
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\broad\b/g, "rd")
    .replace(/\bboulevard\b/g, "blvd")
    .replace(/\bdrive\b/g, "dr")
    .replace(/\blane\b/g, "ln")
    .replace(/\bcourt\b/g, "ct")
    .replace(/\bplace\b/g, "pl")
    .replace(/\bparkway\b/g, "pkwy")
    .replace(/[^a-z0-9]/g, "");
}

export function extractUnit(text: string): { unit: string | null; unitKind: UnitKind; token: string | null } {
  const patterns: Array<{ kind: UnitKind; re: RegExp }> = [
    { kind: "suite", re: /\b(?:suite|ste\.?)\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]*)/i },
    { kind: "apt", re: /\b(?:apt\.?|apartment)\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]*)/i },
    { kind: "unit", re: /\bunit\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]*)/i },
    { kind: "floor", re: /\b(?:floor|fl\.?)\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]*)/i },
    { kind: "room", re: /\b(?:room|rm\.?)\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]*)/i },
    { kind: "building", re: /\b(?:bldg\.?|building)\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-]*)/i },
    { kind: "unit", re: /(?:^|[\s,])#\s*([A-Za-z0-9][A-Za-z0-9\-]*)/ },
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern.re);
    if (match?.[1]) {
      const token = match[1].replace(/-+$/g, "").toUpperCase();
      return { unit: formatUnit(pattern.kind, token), unitKind: pattern.kind, token };
    }
  }
  return { unit: null, unitKind: null, token: null };
}

function titleCaseCity(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function parseAddress(rawInput: string): ParsedAddress | null {
  const raw = rawInput.replace(/\s+/g, " ").trim();
  if (!raw) return null;

  const unitInfo = extractUnit(raw);
  const withoutUnit = raw
    .replace(new RegExp(`\\b${UNIT_PREFIX}\\s*#?\\s*[A-Za-z0-9][A-Za-z0-9\\-]*`, "ig"), " ")
    .replace(/(?:^|[\s,])#\s*[A-Za-z0-9][A-Za-z0-9\-]*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const streetRe = new RegExp(
    `\\b(\\d{1,6}[A-Za-z]?)\\s+((?:[A-Za-z0-9.'\\-]+\\s+){0,6}(?:${STREET_TYPES})\\.?(?:\\s+(?:N|S|E|W|NE|NW|SE|SW|North|South|East|West))?)\\b`,
    "i",
  );
  const streetSource = streetRe.test(withoutUnit) ? withoutUnit : raw;
  streetRe.lastIndex = 0;
  const streetMatch = streetSource.match(streetRe);
  if (!streetMatch || streetMatch.index == null) return null;

  const line1 = `${streetMatch[1]} ${streetMatch[2].replace(/\.$/, "")}`.replace(/\s+/g, " ").trim();
  const afterStreet = streetSource.slice(streetMatch.index + streetMatch[0].length).replace(/^[\s,]+/, "");

  const cityStateZip = afterStreet.match(
    new RegExp(
      `^([A-Za-z][A-Za-z .'-]{0,40}?)(?:,|\\s+)\\s*(${US_STATE}|${CA_PROVINCE})\\b(?:[\\s,]+(\\d{5}(?:-\\d{4})?|[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d))?`,
      "i",
    ),
  ) ?? withoutUnit.match(
    new RegExp(
      `\\b([A-Za-z][A-Za-z .'-]{1,40}),\\s*(${US_STATE}|${CA_PROVINCE})\\s+(\\d{5}(?:-\\d{4})?|[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d)\\b`,
      "i",
    ),
  );

  let city: string | null = cityStateZip ? titleCaseCity(cityStateZip[1]) : null;
  let region: string | null = cityStateZip ? cityStateZip[2].toUpperCase() : null;
  let postal: string | null = cityStateZip?.[3] ? cityStateZip[3].toUpperCase().replace(/\s+/, " ") : null;

  if (!city) {
    const loose = afterStreet.match(
      new RegExp(`^([A-Za-z][A-Za-z .'-]{1,40}?)\\s+(${US_STATE}|${CA_PROVINCE})\\s+(\\d{5}(?:-\\d{4})?)\\b`, "i"),
    );
    if (loose) {
      city = titleCaseCity(loose[1]);
      region = loose[2].toUpperCase();
      postal = loose[3];
    }
  }

  if (!postal) {
    const zip = withoutUnit.match(/\b(\d{5}(?:-\d{4})?)\b/);
    const ca = withoutUnit.match(/\b([A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d)\b/);
    postal = zip?.[1] ?? ca?.[1]?.toUpperCase() ?? null;
  }

  if (!region) {
    const regionMatch = withoutUnit.match(new RegExp(`\\b(${US_STATE}|${CA_PROVINCE})\\b`));
    region = regionMatch?.[1]?.toUpperCase() ?? null;
  }

  const country = region && new RegExp(`^(${CA_PROVINCE})$`).test(region)
    ? "Canada"
    : region
      ? "United States"
      : null;

  return {
    line1,
    unit: unitInfo.unit,
    unitKind: unitInfo.unitKind,
    city,
    region,
    postal,
    country,
    raw,
  };
}

export function formatAddress(parsed: ParsedAddress, includeUnit = true): string {
  const parts = [parsed.line1];
  if (includeUnit && parsed.unit) parts.push(parsed.unit);
  const locality = [parsed.city, parsed.region].filter(Boolean).join(", ");
  if (locality && parsed.postal) parts.push(`${locality} ${parsed.postal}`);
  else if (locality) parts.push(locality);
  else if (parsed.postal) parts.push(parsed.postal);
  if (parsed.country) parts.push(parsed.country);
  return parts.join(", ");
}

export function addressWithoutUnit(parsed: ParsedAddress): string {
  return formatAddress(parsed, false);
}

export function findAddressCandidates(text: string): ParsedAddress[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const blobs: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    blobs.push(lines[i]);
    if (i + 1 < lines.length) blobs.push(`${lines[i]} ${lines[i + 1]}`);
    if (i + 2 < lines.length) blobs.push(`${lines[i]} ${lines[i + 1]} ${lines[i + 2]}`);
  }
  blobs.push(text.replace(/\s+/g, " "));

  const seen = new Set<string>();
  const found: ParsedAddress[] = [];
  for (const blob of blobs) {
    const parsed = parseAddress(blob);
    if (!parsed) continue;
    const key = `${streetKey(parsed.line1)}|${normalizeUnitToken(parsed.unit) ?? ""}|${parsed.postal ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(parsed);
  }

  return found.sort((a, b) => scoreAddress(b) - scoreAddress(a));
}

function scoreAddress(parsed: ParsedAddress): number {
  let score = 1;
  if (parsed.city) score += 2;
  if (parsed.region) score += 2;
  if (parsed.postal) score += 3;
  if (parsed.unit) score += 2;
  return score;
}
