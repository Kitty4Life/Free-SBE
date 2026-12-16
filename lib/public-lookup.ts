import { addressWithoutUnit, formatAddress } from "./address";
import { googleMapsSearchUrl, placeQuery } from "./maps-link";
import type { LookupRequest, PlaceKind } from "./types";

const UA = "ReceiptPlaceFinder/1.0 (https://github.com/Kitty4Life/Free-SBE)";

export type CensusHit = {
  matchedAddress: string;
  lat: number;
  lon: number;
};

export type WikiPlace = {
  title: string;
  lat: number;
  lon: number;
  dist: number;
  kind: PlaceKind;
  description: string | null;
};

export async function geocodeCensus(request: LookupRequest): Promise<CensusHit | null> {
  if (request.parsed.country && request.parsed.country !== "United States") return null;
  const url = new URL("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress");
  url.searchParams.set("address", addressWithoutUnit(request.parsed));
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");
  const response = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    result?: { addressMatches?: Array<{ matchedAddress: string; coordinates: { x: number; y: number } }> };
  };
  const match = data.result?.addressMatches?.[0];
  if (!match) return null;
  return {
    matchedAddress: match.matchedAddress,
    lat: match.coordinates.y,
    lon: match.coordinates.x,
  };
}

export async function nearbyWikiPlaces(lat: number, lon: number): Promise<WikiPlace[]> {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "geosearch");
  url.searchParams.set("gscoord", `${lat}|${lon}`);
  url.searchParams.set("gsradius", "120");
  url.searchParams.set("gslimit", "12");
  url.searchParams.set("format", "json");
  const response = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return [];
  const data = (await response.json()) as {
    query?: { geosearch?: Array<{ title: string; lat: number; lon: number; dist: number }> };
  };
  const rows = data.query?.geosearch ?? [];
  return rows
    .filter((row) => !/\b(shooting|incident|attack|election|album|song)\b/i.test(row.title))
    .filter((row) => !/^[A-Z]{3,5}(?:-FM)?$/.test(row.title))
    .filter((row) => !/\(\d{4}/.test(row.title))
    .map((row) => ({
      title: row.title,
      lat: row.lat,
      lon: row.lon,
      dist: row.dist,
      kind: guessWikiKind(row.title),
      description: null,
    }));
}

export async function searchWikiByName(name: string): Promise<{ title: string; description: string | null } | null> {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "search");
  url.searchParams.set("srsearch", name);
  url.searchParams.set("srlimit", "3");
  url.searchParams.set("format", "json");
  const response = await fetch(url, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    query?: { search?: Array<{ title: string; snippet: string }> };
  };
  const hit = data.query?.search?.[0];
  if (!hit) return null;
  return { title: hit.title, description: hit.snippet.replace(/<[^>]+>/g, "") };
}

function guessWikiKind(title: string): PlaceKind {
  if (/\b(building|tower|center|centre|plaza|mall|station)\b/i.test(title)) return "building";
  if (/\b(house|home|residence|apartment)\b/i.test(title)) return "residence";
  return "business";
}

export function publicMapsUrl(name: string | null, request: LookupRequest, matched?: string | null): string {
  const address = request.parsed.line1 ? formatAddress(request.parsed) : matched || request.addressQuery;
  return googleMapsSearchUrl(placeQuery(name, address));
}
