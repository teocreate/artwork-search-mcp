import type { Artwork } from "./types.js";

const BASE = "https://collectionapi.metmuseum.org/public/collection/v1";
const TIMEOUT = 12_000;

interface MetObject {
  objectID: number;
  title: string;
  artistDisplayName: string;
  objectDate: string;
  primaryImage: string;
  primaryImageSmall: string;
  isPublicDomain: boolean;
  creditLine: string;
}

async function fetchObject(id: number): Promise<MetObject> {
  const res = await fetch(`${BASE}/objects/${id}`, {
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<MetObject>;
}

function toArtwork(obj: MetObject): Artwork {
  return {
    id: String(obj.objectID),
    source: "met",
    title: obj.title || "Untitled",
    artist: obj.artistDisplayName || "Unknown Artist",
    date: obj.objectDate || "",
    imageUrl: obj.primaryImage,
    thumbnailUrl: obj.primaryImageSmall || obj.primaryImage,
    attribution:
      obj.creditLine ||
      `The Metropolitan Museum of Art — ${obj.title}`,
    sourceMuseum: "The Metropolitan Museum of Art",
  };
}

export async function searchMet(query: string): Promise<Artwork[]> {
  const url =
    `${BASE}/search?isPublicDomain=true&hasImages=true&q=` +
    encodeURIComponent(query);

  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) throw new Error(`Met search HTTP ${res.status}`);

  const data = (await res.json()) as {
    total: number;
    objectIDs: number[] | null;
  };
  if (!data.objectIDs?.length) return [];

  // Fetch up to 10 candidates in parallel and keep the first 5 with images
  const settled = await Promise.allSettled(
    data.objectIDs.slice(0, 10).map(fetchObject)
  );

  return settled
    .filter(
      (r): r is PromiseFulfilledResult<MetObject> => r.status === "fulfilled"
    )
    .map((r) => r.value)
    .filter((obj) => obj.isPublicDomain && obj.primaryImage)
    .slice(0, 5)
    .map(toArtwork);
}

export async function getMetById(id: string): Promise<Artwork | null> {
  const numId = parseInt(id, 10);
  if (isNaN(numId)) return null;
  try {
    const obj = await fetchObject(numId);
    if (!obj.isPublicDomain || !obj.primaryImage) return null;
    return toArtwork(obj);
  } catch {
    return null;
  }
}
