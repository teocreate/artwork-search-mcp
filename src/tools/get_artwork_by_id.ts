import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getMetById } from "../sources/met.js";
import { getWikimediaById } from "../sources/wikimedia.js";
import { getEuropeanaById } from "../sources/europeana.js";

export function registerGetArtworkById(server: McpServer): void {
  server.tool(
    "get_artwork_by_id",
    [
      "Retrieve full metadata and the highest-resolution imageUrl for a single artwork.",
      "Use the id and source values returned by search_artwork.",
      "Met ids are numeric strings (e.g. '437329').",
      "Wikimedia ids are the file page title (e.g. 'File:Water_Lilies.jpg').",
      "Europeana ids are the record path (e.g. '/90402/RP_P_OB_84_548').",
    ].join(" "),
    {
      id: z
        .string()
        .describe("Artwork id as returned by search_artwork"),
      source: z
        .enum(["met", "wikimedia", "europeana"])
        .describe("Which API owns this id"),
    },
    async ({ id, source }) => {
      let artwork = null;

      if (source === "met") artwork = await getMetById(id).catch(() => null);
      else if (source === "wikimedia")
        artwork = await getWikimediaById(id).catch(() => null);
      else if (source === "europeana")
        artwork = await getEuropeanaById(id).catch(() => null);

      if (!artwork) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Artwork not found: id="${id}" source="${source}". It may have been removed or the id may be incorrect.`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(artwork, null, 2),
          },
        ],
      };
    }
  );
}
