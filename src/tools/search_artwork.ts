import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Artwork } from "../sources/types.js";
import { searchMet } from "../sources/met.js";
import { searchWikimedia } from "../sources/wikimedia.js";
import { searchEuropeana } from "../sources/europeana.js";

export function registerSearchArtwork(server: McpServer): void {
  server.tool(
    "search_artwork",
    [
      "Search for public domain artwork images by artist name, title, or art movement.",
      "Returns results from the Met Museum Open Access collection, Wikimedia Commons, and Europeana.",
      "Each result includes title, artist, date, full-resolution imageUrl, thumbnailUrl, attribution text, and sourceMuseum.",
      "Pass the returned id and source values to get_artwork_by_id for full metadata,",
      "or pass imageUrl directly to get_artwork_image_base64 to retrieve the image for insertion.",
    ].join(" "),
    {
      query: z
        .string()
        .describe(
          "Search terms — e.g. 'Monet water lilies', 'Romanticism landscape', 'Rembrandt portrait'"
        ),
      source: z
        .enum(["met", "wikimedia", "europeana", "all"])
        .optional()
        .default("all")
        .describe(
          "Which public domain source to query. Defaults to 'all' (searches all three in parallel)."
        ),
    },
    async ({ query, source }) => {
      const tasks: Promise<Artwork[]>[] = [];
      if (source === "met" || source === "all")
        tasks.push(searchMet(query).catch((): Artwork[] => []));
      if (source === "wikimedia" || source === "all")
        tasks.push(searchWikimedia(query).catch((): Artwork[] => []));
      if (source === "europeana" || source === "all")
        tasks.push(searchEuropeana(query).catch((): Artwork[] => []));

      const results = (await Promise.all(tasks)).flat();

      if (!results.length) {
        return {
          content: [
            {
              type: "text",
              text: `No public domain artwork found for "${query}". Try different search terms or a specific source.`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(results, null, 2),
          },
        ],
      };
    }
  );
}
