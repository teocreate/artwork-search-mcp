export interface Artwork {
  id: string;
  source: "met" | "wikimedia" | "europeana";
  title: string;
  artist: string;
  date: string;
  imageUrl: string;
  thumbnailUrl: string;
  attribution: string;
  sourceMuseum: string;
}
