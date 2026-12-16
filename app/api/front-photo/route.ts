import { requireIdentity } from "../../../cursor/identity.js";
import { googleStreetViewImageUrl, kartaviewImageUrl } from "../../../lib/front-photo";
import { allowRequest } from "../../../lib/rate-limit";

export const dynamic = "force-dynamic";

function readCoord(value: string | null, min: number, max: number): number | null {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

async function imageResponse(url: string): Promise<Response> {
  const image = await fetch(url, {
    headers: { "user-agent": "ReceiptPlaceFinder/1.0 (https://github.com/Kitty4Life/Free-SBE)" },
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!image.ok) return new Response("The street photo could not be loaded.", { status: 502 });
  const type = image.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) return new Response("The street photo was not an image.", { status: 502 });
  const bytes = await image.arrayBuffer();
  if (bytes.byteLength > 4_000_000) return new Response("The street photo was too large.", { status: 502 });
  return new Response(bytes, {
    headers: {
      "content-type": type,
      "cache-control": "private, max-age=3600",
    },
  });
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (!allowRequest(`photo:${identity.sub}`, 40)) {
    return new Response("Too many photo requests.", { status: 429 });
  }

  const url = new URL(request.url);
  const photoId = url.searchParams.get("id");
  try {
    if (photoId) {
      const imageUrl = await kartaviewImageUrl(photoId);
      if (!imageUrl) return new Response("No street photo was found.", { status: 404 });
      return await imageResponse(imageUrl);
    }

    if (url.searchParams.get("source") === "google") {
      const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "";
      const lat = readCoord(url.searchParams.get("lat"), -90, 90);
      const lon = readCoord(url.searchParams.get("lon"), -180, 180);
      if (!apiKey || lat == null || lon == null) {
        return new Response("No street photo was found.", { status: 404 });
      }
      return await imageResponse(googleStreetViewImageUrl(lat, lon, apiKey));
    }

    return new Response("A street photo id is required.", { status: 400 });
  } catch {
    return new Response("The street photo could not be loaded.", { status: 502 });
  }
}
