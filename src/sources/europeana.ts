import type { Artwork } from "./types.js";

const SEARCH_API = "https://api.europeana.eu/record/v2/search.json";
const TIMEOUT = 12_000;

// Rights URLs that indicate fully public domain works
const PUBLIC_DOMAIN_PATTERNS = [
  "creativecommons.org/publicdomain/zero",
  "creativecommons.org/publicdomain/mark",
];

interface EuropeanaItem {
  id: string;
  title?: string[];
  dcCreator?: string[];
  year?: string[];
  edmIsShownBy?: string[];
  edmPreview?: string[];
  rights?: string[];
  dataProvider?: string[];
}

interface EuropeanaResponse {
  success: boolean;
  items?: EuropeanaItem[];
  error?: string;
}

function isPublicDomain(rights?: string[]): boolean {
  return (
    rights?.some((r) => PUBLIC_DOMAIN_PATTERNS.some((p) => r.includes(p))) ??
    false
  );
}

function itemToArtwork(item: EuropeanaItem): Artwork {
  const title = item.title?.[0] ?? "Untitled";
  const artist = item.dcCreator?.[0] ?? "Unknown Artist";
  const preview = item.edmPreview?.[0] ?? "";
  const full = item.edmIsShownBy?.[0] ?? preview;
  const museum = item.dataProvider?.[0] ?? "Europeana";
  return {
    id: item.id,
    source: "europeana",
    title,
    artist,
    date: item.year?.[0] ?? "",
    imageUrl: full || preview,
    thumbnailUrl: preview || full,
    attribution: `${artist} — ${title}. Via ${museum} / Europeana`,
    sourceMuseum: museum,
  };
}

function apiKey(): string {
  return process.env.EUROPEANA_API_KEY ?? "apidemo";
}

export async function searchEuropeana(query: string): Promise<Artwork[]> {
  const params = new URLSearchParams({
    wskey: apiKey(),
    query,
    qf: "TYPE:IMAGE",
    media: "true",
    rows: "20",
    profile: "standard",
  });

  const res = await fetch(`${SEARCH_API}?${params}`, {
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`Europeana search HTTP ${res.status}`);

  const data = (await res.json()) as EuropeanaResponse;
  if (!data.success || !data.items) return [];

  return data.items
    .filter(
      (item) =>
        isPublicDomain(item.rights) &&
        (item.edmPreview?.[0] || item.edmIsShownBy?.[0])
    )
    .slice(0, 5)
    .map(itemToArtwork);
}

export async function getEuropeanaById(id: string): Promise<Artwork | null> {
  // Use the search API with an exact ID filter — simpler than the record API
  const params = new URLSearchParams({
    wskey: apiKey(),
    query: `europeana_id:"${id}"`,
    media: "true",
    rows: "1",
    profile: "standard",
  });

  const res = await fetch(`${SEARCH_API}?${params}`, {
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) return null;

  const data = (await res.json()) as EuropeanaResponse;
  if (!data.success || !data.items?.length) return null;

  const item = data.items[0];
  if (
    !isPublicDomain(item.rights) ||
    !(item.edmPreview?.[0] || item.edmIsShownBy?.[0])
  )
    return null;

  return itemToArtwork(item);
}
