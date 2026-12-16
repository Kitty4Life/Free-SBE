import type { FrontPhoto, LookupResponse } from "./types";

const UA = "ReceiptPlaceFinder/1.0 (https://github.com/Kitty4Life/Free-SBE)";

export type StreetShot = {
  id: string;
  lat: number;
  lon: number;
  heading: number | null;
  shotDate: string | null;
};

export type ResolvedFrontImage = {
  url: string;
  credit: string;
  facing: "front" | "nearby";
  crop: "left" | "right" | null;
  lat: number;
  lon: number;
  photoId: string | null;
  source: "google" | "kartaview";
};

export function streetViewUrl(lat: number, lon: number): string {
  const url = new URL("https://www.google.com/maps/@");
  url.searchParams.set("api", "1");
  url.searchParams.set("map_action", "pano");
  url.searchParams.set("viewpoint", `${lat},${lon}`);
  return url.toString();
}

export function frontPhotoUrl(photo: { source: "google" | "kartaview"; photoId: string | null; lat: number; lon: number }): string {
  const url = new URL("http://local/api/front-photo");
  if (photo.source === "kartaview" && photo.photoId) {
    url.searchParams.set("id", photo.photoId);
  } else {
    url.searchParams.set("source", "google");
    url.searchParams.set("lat", photo.lat.toFixed(6));
    url.searchParams.set("lon", photo.lon.toFixed(6));
  }
  return `${url.pathname}${url.search}`;
}

function toRad(value: number): number {
  return (value * Math.PI) / 180;
}

export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const earth = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function headingDelta(heading: number, bearing: number): number {
  const delta = Math.abs(heading - bearing) % 360;
  return delta > 180 ? 360 - delta : delta;
}

export function buildingSideForCamera(
  roadBearing: number,
  addressSide: "L" | "R",
  cameraHeading: number,
): "left" | "right" | null {
  const withRoad = headingDelta(cameraHeading, roadBearing) <= 40;
  const againstRoad = headingDelta(cameraHeading, (roadBearing + 180) % 360) <= 40;
  if (!withRoad && !againstRoad) return null;
  const buildingOnRight = withRoad ? addressSide === "R" : addressSide === "L";
  return buildingOnRight ? "right" : "left";
}

export function chooseFrontShot(shots: StreetShot[], lat: number, lon: number): { shot: StreetShot; facing: "front" | "nearby" } | null {
  if (!shots.length) return null;
  const ranked = shots
    .map((shot) => {
      const distance = distanceMeters(shot.lat, shot.lon, lat, lon);
      const bearing = bearingDegrees(shot.lat, shot.lon, lat, lon);
      const delta = shot.heading == null ? 90 : headingDelta(shot.heading, bearing);
      const facingFront = shot.heading != null && delta <= 55 && distance <= 90;
      const score = (facingFront ? 200 : 0) - delta - distance / 4;
      return { shot, facingFront, score };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  return { shot: best.shot, facing: best.facingFront ? "front" : "nearby" };
}

export function chooseApproachShot(
  shots: StreetShot[],
  lat: number,
  lon: number,
  roadBearing: number,
): StreetShot | null {
  return approachShots(shots, lat, lon, roadBearing)[0] ?? null;
}

export function approachShots(
  shots: StreetShot[],
  lat: number,
  lon: number,
  roadBearing: number,
): StreetShot[] {
  return shots
    .filter((shot) => shot.heading != null)
    .map((shot) => {
      const distance = distanceMeters(shot.lat, shot.lon, lat, lon);
      const ahead = headingDelta(shot.heading as number, bearingDegrees(shot.lat, shot.lon, lat, lon));
      const along = Math.min(
        headingDelta(shot.heading as number, roadBearing),
        headingDelta(shot.heading as number, (roadBearing + 180) % 360),
      );
      return { shot, distance, ahead, along };
    })
    .filter((row) => row.along <= 30 && row.ahead <= 30 && row.distance >= 10 && row.distance <= 45)
    .sort((a, b) => a.distance - b.distance)
    .map((row) => row.shot);
}

async function kartaviewNearby(lat: number, lon: number): Promise<StreetShot[]> {
  const shots: StreetShot[] = [];
  for (let page = 1; page <= 4; page += 1) {
    const body = new URLSearchParams({
      lat: String(lat),
      lng: String(lon),
      radius: "140",
      ipp: "100",
      page: String(page),
    });
    const response = await fetch("https://api.kartaview.org/1.0/list/nearby-photos/", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) break;
    const data = (await response.json()) as {
      status?: { apiCode?: number };
      currentPageItems?: Array<{ id?: string; lat?: string; lng?: string; heading?: string; shot_date?: string }>;
    };
    if (data.status?.apiCode !== 600) break;
    const pageShots = (data.currentPageItems ?? [])
      .map((item) => ({
        id: String(item.id ?? ""),
        lat: Number(item.lat),
        lon: Number(item.lng),
        heading: item.heading == null || item.heading === "" ? null : Number(item.heading),
        shotDate: item.shot_date ?? null,
      }))
      .filter((shot) => shot.id && Number.isFinite(shot.lat) && Number.isFinite(shot.lon));
    shots.push(...pageShots);
    if (pageShots.length < 100) break;
  }
  return shots.sort((a, b) => distanceMeters(a.lat, a.lon, lat, lon) - distanceMeters(b.lat, b.lon, lat, lon));
}

function safeKartaviewUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "cdn.kartaview.org") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function kartaviewImageUrl(photoId: string): Promise<string | null> {
  if (!/^\d{1,16}$/.test(photoId)) return null;
  const response = await fetch(`https://api.kartaview.org/2.0/photo/?id=${photoId}`, {
    headers: { "user-agent": UA },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    result?: { data?: Array<{ imageProcUrl?: string; imageLthUrl?: string; imageThUrl?: string }> };
  };
  const photo = data.result?.data?.[0];
  const candidates = [photo?.imageProcUrl, photo?.imageLthUrl, photo?.imageThUrl]
    .map((url) => safeKartaviewUrl(url))
    .filter((url): url is string => Boolean(url));
  for (const url of candidates) {
    try {
      const image = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) });
      if (!image.ok) continue;
      const bytes = await image.arrayBuffer();
      if (bytes.byteLength >= 80000) return url;
    } catch {
      continue;
    }
  }
  return candidates[0] ?? null;
}

async function googleStreetViewAvailable(lat: number, lon: number, apiKey: string): Promise<boolean> {
  const url = new URL("https://maps.googleapis.com/maps/api/streetview/metadata");
  url.searchParams.set("location", `${lat},${lon}`);
  url.searchParams.set("source", "outdoor");
  url.searchParams.set("key", apiKey);
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return false;
  const data = (await response.json()) as { status?: string };
  return data.status === "OK";
}

export function googleStreetViewImageUrl(lat: number, lon: number, apiKey: string): string {
  const url = new URL("https://maps.googleapis.com/maps/api/streetview");
  url.searchParams.set("size", "640x420");
  url.searchParams.set("location", `${lat},${lon}`);
  url.searchParams.set("fov", "80");
  url.searchParams.set("pitch", "0");
  url.searchParams.set("source", "outdoor");
  url.searchParams.set("key", apiKey);
  return url.toString();
}

type CensusMatch = {
  lat: number;
  lon: number;
  side: "L" | "R" | null;
  streetName: string | null;
  matchedAddress: string;
};

async function geocodeUsAddress(address: string): Promise<CensusMatch | null> {
  const url = new URL("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress");
  url.searchParams.set("address", address);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");
  const response = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    result?: {
      addressMatches?: Array<{
        matchedAddress?: string;
        coordinates?: { x?: number; y?: number };
        tigerLine?: { side?: string };
        addressComponents?: { streetName?: string; fromAddress?: string };
      }>;
    };
  };
  const match = data.result?.addressMatches?.[0];
  if (!match?.coordinates || match.coordinates.x == null || match.coordinates.y == null) return null;
  const side = match.tigerLine?.side === "L" || match.tigerLine?.side === "R" ? match.tigerLine.side : null;
  return {
    lat: match.coordinates.y,
    lon: match.coordinates.x,
    side,
    streetName: match.addressComponents?.streetName ?? null,
    matchedAddress: match.matchedAddress ?? address,
  };
}

function streetMatches(address: string, match: CensusMatch): boolean {
  const house = address.match(/\b(\d{1,6})\b/)?.[1];
  if (house && !match.matchedAddress.startsWith(house)) return false;
  if (!match.streetName) return false;
  const street = match.streetName.toUpperCase().replace(/^(N|S|E|W|NE|NW|SE|SW)\s+/, "");
  const spoken = address.toUpperCase();
  if (spoken.includes(street)) return true;
  const ordinals: Record<string, string> = { "1ST": "FIRST", "2ND": "SECOND", "3RD": "THIRD", "4TH": "FOURTH", "5TH": "FIFTH" };
  return Boolean(ordinals[street] && spoken.includes(ordinals[street]));
}

async function roadBearingNear(lat: number, lon: number, streetName: string | null): Promise<number | null> {
  const params = new URLSearchParams({
    geometry: `${lon},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    distance: "40",
    units: "esriSRUnit_Meter",
    outFields: "NAME",
    returnGeometry: "true",
    outSR: "4326",
    f: "json",
  });
  const response = await fetch(
    `https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/8/query?${params}`,
    { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8000) },
  );
  if (!response.ok) return null;
  const data = (await response.json()) as {
    features?: Array<{ attributes?: { NAME?: string }; geometry?: { paths?: number[][][] } }>;
  };
  const wanted = (streetName ?? "").toUpperCase();
  const feature =
    data.features?.find((item) => (item.attributes?.NAME ?? "").toUpperCase().includes(wanted)) ?? data.features?.[0];
  const points = feature?.geometry?.paths?.[0];
  if (!points || points.length < 2) return null;
  let best: { dist: number; a: number[]; b: number[] } | null = null;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const dist = (mx - lon) ** 2 + (my - lat) ** 2;
    if (!best || dist < best.dist) best = { dist, a, b };
  }
  if (!best) return null;
  return bearingDegrees(best.a[1], best.a[0], best.b[1], best.b[0]);
}

export async function resolveFrontImage(lat: number, lon: number, address?: string): Promise<ResolvedFrontImage | null> {
  let pointLat = lat;
  let pointLon = lon;
  let side: "L" | "R" | null = null;
  let streetName: string | null = null;

  if (address && /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/.test(address)) {
    try {
      const match = (await geocodeUsAddress(address)) ?? (await geocodeUsAddress(address));
      if (match && streetMatches(address, match)) {
        pointLat = match.lat;
        pointLon = match.lon;
        side = match.side;
        streetName = match.streetName;
      }
    } catch {
      // Keep the place coordinates.
    }
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "";
  if (apiKey) {
    try {
      if (await googleStreetViewAvailable(pointLat, pointLon, apiKey)) {
        const resolved = {
          url: googleStreetViewImageUrl(pointLat, pointLon, apiKey),
          credit: "Google Street View",
          facing: "front" as const,
          crop: null,
          lat: pointLat,
          lon: pointLon,
          photoId: null,
          source: "google" as const,
        };
        return resolved;
      }
    } catch {
      // Fall through to open street imagery.
    }
  }

  const shots = await kartaviewNearby(pointLat, pointLon);
  const ranked: Array<{ shot: StreetShot; crop: "left" | "right" | null }> = [];
  let roadBearing: number | null = null;
  if (side && streetName) {
    try {
      roadBearing = (await roadBearingNear(pointLat, pointLon, streetName)) ?? (await roadBearingNear(pointLat, pointLon, streetName));
      if (roadBearing != null) {
        for (const approach of approachShots(shots, pointLat, pointLon, roadBearing).slice(0, 8)) {
          if (approach.heading == null) continue;
          ranked.push({ shot: approach, crop: buildingSideForCamera(roadBearing, side, approach.heading) });
        }
      }
    } catch {
      // Fall back to the nearest usable street photo.
    }
  }
  const fallback = chooseFrontShot(shots, pointLat, pointLon);
  const fallbackCrop =
    fallback?.shot.heading != null && roadBearing != null && side
      ? buildingSideForCamera(roadBearing, side, fallback.shot.heading)
      : null;
  if (fallback) ranked.push({ shot: fallback.shot, crop: fallbackCrop });
  for (const shot of shots) {
    if (!ranked.some((row) => row.shot.id === shot.id)) {
      const crop = shot.heading != null && roadBearing != null && side ? buildingSideForCamera(roadBearing, side, shot.heading) : null;
      ranked.push({ shot, crop });
    }
  }

  let checked = 0;
  for (const candidate of ranked) {
    if (checked >= 40) break;
    checked += 1;
    const url = await kartaviewImageUrl(candidate.shot.id);
    if (!url) continue;
    try {
      const image = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) });
      if (!image.ok) continue;
      const bytes = await image.arrayBuffer();
      if (bytes.byteLength < 80000) continue;
        const resolved = {
        url,
        credit: candidate.shot.shotDate ? `KartaView, ${candidate.shot.shotDate}` : "KartaView",
        facing: candidate.crop ? ("front" as const) : ("nearby" as const),
        crop: candidate.crop,
        lat: pointLat,
        lon: pointLon,
        photoId: candidate.shot.id,
        source: "kartaview" as const,
      };
      return resolved;
    } catch {
      continue;
    }
  }
  return null;
}

export async function attachFrontPhoto(result: LookupResponse, address: string): Promise<LookupResponse> {
  const lat = result.place.lat;
  const lon = result.place.lon;
  if (lat == null || lon == null) {
    return {
      ...result,
      place: {
        ...result.place,
        streetViewUrl: null,
        photo: null,
        photoNote: "No map point was available, so a front photo could not be loaded.",
      },
    };
  }

  let resolved: ResolvedFrontImage | null = null;
  try {
    resolved = await resolveFrontImage(lat, lon, address);
  } catch {
    resolved = null;
  }

  const photoLat = resolved?.lat ?? lat;
  const photoLon = resolved?.lon ?? lon;
  const photo: FrontPhoto | null = resolved
    ? {
        imageUrl: frontPhotoUrl(resolved),
        caption: resolved.source === "google"
          ? "Front of this address."
          : resolved.crop
            ? "Street view of the building side of this address."
            : "Street view at this address.",
        credit: resolved.credit,
        facing: resolved.facing,
        crop: resolved.crop,
      }
    : null;

  return {
    ...result,
    place: {
      ...result.place,
      streetViewUrl: streetViewUrl(photoLat, photoLon),
      photo,
      photoNote: photo ? null : "No street photo was found for this address. Open Street View to look for the front of the building.",
    },
  };
}
