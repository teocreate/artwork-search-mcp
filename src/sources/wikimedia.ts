import type { Artwork } from "./types.js";

const API = "https://commons.wikimedia.org/w/api.php";
const TIMEOUT = 12_000;

interface ImageInfo {
  url: string;
  thumburl?: string;
  extmetadata?: {
    LicenseShortName?: { value: string };
    Artist?: { value: string };
    DateTimeOriginal?: { value: string };
    ObjectName?: { value: string };
    Credit?: { value: string };
  };
}

interface WikiPage {
  title: string;
  imageinfo?: ImageInfo[];
}

function isPublicDomain(license?: string): boolean {
  if (!license) return false;
  const l = license.toLowerCase();
  return l.includes("public domain") || l.startsWith("pd") || l === "cc0";
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, "").trim();
}

function pageToArtwork(page: WikiPage): Artwork {
  const ii = page.imageinfo![0];
  const m = ii.extmetadata ?? {};
  const title =
    m.ObjectName?.value ??
    page.title.replace(/^File:/, "").replace(/\.[^.]+$/, "");
  const artist = m.Artist?.value ? stripHtml(m.Artist.value) : "Unknown Artist";
  return {
    id: page.title,
    source: "wikimedia",
    title,
    artist,
    date: m.DateTimeOriginal?.value ?? "",
    imageUrl: ii.url,
    thumbnailUrl: ii.thumburl ?? ii.url,
    attribution: m.Credit?.value
      ? stripHtml(m.Credit.value)
      : `Wikimedia Commons — ${title}`,
    sourceMuseum: "Wikimedia Commons",
  };
}

export async function searchWikimedia(query: string): Promise<Artwork[]> {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "6", // File: namespace
    gsrlimit: "20",
    prop: "imageinfo",
    iiprop: "url|extmetadata|thumburl",
    iiurlwidth: "600",
    format: "json",
    origin: "*",
  });

  const res = await fetch(`${API}?${params}`, {
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`Wikimedia search HTTP ${res.status}`);

  const data = (await res.json()) as {
    query?: { pages?: Record<string, WikiPage> };
  };
  const pages = Object.values(data.query?.pages ?? {});

  return pages
    .filter((p) => {
      const ii = p.imageinfo?.[0];
      return ii?.url && isPublicDomain(ii.extmetadata?.LicenseShortName?.value);
    })
    .slice(0, 5)
    .map(pageToArtwork);
}

export async function getWikimediaById(id: string): Promise<Artwork | null> {
  const params = new URLSearchParams({
    action: "query",
    titles: id,
    prop: "imageinfo",
    iiprop: "url|extmetadata|thumburl",
    format: "json",
    origin: "*",
  });

  const res = await fetch(`${API}?${params}`, {
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    query?: { pages?: Record<string, WikiPage> };
  };
  const pages = Object.values(data.query?.pages ?? {});
  if (!pages.length) return null;

  const page = pages[0];
  const ii = page.imageinfo?.[0];
  if (!ii?.url || !isPublicDomain(ii.extmetadata?.LicenseShortName?.value))
    return null;

  return pageToArtwork(page);
}
