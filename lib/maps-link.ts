export function googleMapsSearchUrl(query: string, placeId?: string | null): string {
  const url = new URL("https://www.google.com/maps/search/");
  url.searchParams.set("api", "1");
  url.searchParams.set("query", query.trim());
  if (placeId) url.searchParams.set("query_place_id", placeId);
  return url.toString();
}

export function placeQuery(name: string | null, address: string): string {
  const cleanName = name?.trim() ?? "";
  const cleanAddress = address.trim();
  if (cleanName && cleanAddress && !cleanAddress.toLowerCase().includes(cleanName.toLowerCase())) {
    return `${cleanName}, ${cleanAddress}`;
  }
  return cleanAddress || cleanName;
}
