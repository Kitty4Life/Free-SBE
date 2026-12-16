import { formatUnit, normalizeUnitToken, streetKey, unitsMatch } from "./address";
import { googleMapsSearchUrl, placeQuery } from "./maps-link";
import type { ParsedAddress, PlaceKind, Tenant } from "./types";

export type SamplePlace = {
  id: string;
  name: string;
  kind: PlaceKind;
  line1: string;
  unit: string | null;
  city: string;
  region: string;
  postal: string;
  country: string;
  phone: string | null;
  types: string[];
  buildingName: string | null;
  summary: string;
  lat: number;
  lon: number;
  multiPersonHome?: boolean;
};

export const SAMPLE_PLACES: SamplePlace[] = [
  {
    id: "harbor-pine",
    name: "Harbor & Pine Cafe",
    kind: "business",
    line1: "88 King Street West",
    unit: "Suite 1200",
    city: "Toronto",
    region: "ON",
    postal: "M5H 1K1",
    country: "Canada",
    phone: "416-555-0148",
    types: ["cafe", "restaurant"],
    buildingName: "King West Tower",
    summary: "A cafe on the 12th floor of King West Tower. The suite number separates it from the lobby shops.",
    lat: 43.648571,
    lon: -79.381959,
  },
  {
    id: "king-dental",
    name: "King West Dental",
    kind: "business",
    line1: "88 King Street West",
    unit: "Suite 800",
    city: "Toronto",
    region: "ON",
    postal: "M5H 1K1",
    country: "Canada",
    phone: "416-555-0190",
    types: ["dentist", "health"],
    buildingName: "King West Tower",
    summary: "A dental office in Suite 800 of the same tower.",
    lat: 43.648571,
    lon: -79.381959,
  },
  {
    id: "lobby-news",
    name: "King West News",
    kind: "business",
    line1: "88 King Street West",
    unit: "Suite 100",
    city: "Toronto",
    region: "ON",
    postal: "M5H 1K1",
    country: "Canada",
    phone: "416-555-0112",
    types: ["convenience_store", "store"],
    buildingName: "King West Tower",
    summary: "The lobby newsstand. Same street address, different suite.",
    lat: 43.648571,
    lon: -79.381959,
  },
  {
    id: "riverside-14b",
    name: "South First Court, Unit 14B",
    kind: "residence",
    line1: "2000 South First Street",
    unit: "Unit 14B",
    city: "Austin",
    region: "TX",
    postal: "78704",
    country: "United States",
    phone: null,
    types: ["apartment", "residence"],
    buildingName: "South First Court",
    summary: "Apartment 14B in a multi-unit building. The unit stays on the map pin so it is not mixed up with 14A.",
    lat: 30.245604,
    lon: -97.75704,
    multiPersonHome: true,
  },
  {
    id: "riverside-14a",
    name: "South First Court, Unit 14A",
    kind: "residence",
    line1: "2000 South First Street",
    unit: "Unit 14A",
    city: "Austin",
    region: "TX",
    postal: "78704",
    country: "United States",
    phone: null,
    types: ["apartment", "residence"],
    buildingName: "South First Court",
    summary: "The neighboring apartment on the same floor.",
    lat: 30.245604,
    lon: -97.75704,
    multiPersonHome: true,
  },
  {
    id: "maple-household",
    name: "Household at 908 Blanco Street",
    kind: "residence",
    line1: "908 Blanco Street",
    unit: null,
    city: "Austin",
    region: "TX",
    postal: "78703",
    country: "United States",
    phone: null,
    types: ["house", "residence"],
    buildingName: null,
    summary: "A single-family home. More than one person can live here, so the place is the household at this address.",
    lat: 30.275817,
    lon: -97.755217,
    multiPersonHome: true,
  },
];

export type SampleReceipt = {
  id: string;
  title: string;
  blurb: string;
  lines: string[];
};

export const SAMPLE_RECEIPTS: SampleReceipt[] = [
  {
    id: "suite-cafe",
    title: "Suite inside a tower",
    blurb: "Harbor & Pine Cafe, Suite 1200",
    lines: [
      "HARBOR & PINE CAFE",
      "88 King Street West",
      "Suite 1200",
      "Toronto, ON M5H 1K1",
      "416-555-0148",
      "Receipt 1842",
      "Latte          5.50",
      "Total          5.50",
    ],
  },
  {
    id: "apartment-unit",
    title: "Unit in a multi-person building",
    blurb: "South First Court, Unit 14B",
    lines: [
      "SOUTH FIRST MARKET DELIVERY",
      "Deliver to:",
      "Maya Chen and Luis Ortega",
      "2000 South First Street",
      "Unit 14B",
      "Austin, TX 78704",
      "Order 5521",
      "Total         28.40",
    ],
  },
  {
    id: "shared-home",
    title: "Shared household",
    blurb: "Two people named at one home",
    lines: [
      "BLANCO HOME SERVICES",
      "Service for:",
      "Jordan Hale and Sam Hale",
      "908 Blanco Street",
      "Austin, TX 78703",
      "Invoice 903",
      "Total         140.00",
    ],
  },
];

export function sampleAddress(place: SamplePlace): string {
  const unit = place.unit ? `, ${place.unit}` : "";
  return `${place.line1}${unit}, ${place.city}, ${place.region} ${place.postal}, ${place.country}`;
}

export function sampleMapsUrl(place: SamplePlace): string {
  return googleMapsSearchUrl(placeQuery(place.kind === "residence" ? place.buildingName ?? place.name : place.name, sampleAddress(place)));
}

export function sampleTenants(place: SamplePlace, includeSelf = false): Tenant[] {
  return SAMPLE_PLACES.filter(
    (candidate) =>
      streetKey(candidate.line1) === streetKey(place.line1) &&
      candidate.city.toLowerCase() === place.city.toLowerCase() &&
      (includeSelf || candidate.id !== place.id),
  ).map((candidate) => ({
    id: candidate.id,
    name: candidate.name,
    unit: candidate.unit,
    kind: candidate.kind,
    mapsUrl: sampleMapsUrl(candidate),
    summary: candidate.summary,
  }));
}

export function matchSamplePlaces(parsed: ParsedAddress, merchantHint: string | null, phoneHint: string | null): SamplePlace[] {
  const street = streetKey(parsed.line1);
  const scored = SAMPLE_PLACES.map((place) => {
    let score = 0;
    if (streetKey(place.line1) === street) score += 40;
    if (parsed.city && place.city.toLowerCase() === parsed.city.toLowerCase()) score += 15;
    if (parsed.postal && place.postal.replace(/\s/g, "") === parsed.postal.replace(/\s/g, "")) score += 15;
    if (unitsMatch(place.unit, parsed.unit)) score += 30;
    else if (parsed.unit && place.unit && !unitsMatch(place.unit, parsed.unit)) score -= 20;
    if (merchantHint && place.name.toLowerCase().includes(merchantHint.toLowerCase().slice(0, 12))) score += 20;
    if (merchantHint && merchantHint.toLowerCase().includes(place.name.toLowerCase().split(",")[0].slice(0, 10))) score += 10;
    if (phoneHint && place.phone && digits(phoneHint) === digits(place.phone)) score += 25;
    return { place, score };
  })
    .filter((row) => row.score >= 40)
    .sort((a, b) => b.score - a.score);

  return scored.map((row) => row.place);
}

export function sampleById(id: string): SamplePlace | undefined {
  return SAMPLE_PLACES.find((place) => place.id === id);
}

function digits(value: string): string {
  return value.replace(/\D/g, "").replace(/^1/, "");
}

export function sampleUnitLabel(place: SamplePlace): string | null {
  if (!place.unit) return null;
  const token = normalizeUnitToken(place.unit);
  if (place.unit.toLowerCase().startsWith("suite")) return formatUnit("suite", token);
  if (place.unit.toLowerCase().startsWith("apt")) return formatUnit("apt", token);
  return place.unit;
}
