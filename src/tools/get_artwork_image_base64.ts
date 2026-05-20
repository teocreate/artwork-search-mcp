import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB guard
const FETCH_TIMEOUT = 30_000;

// Allow only HTTP/HTTPS and block private-network addresses to prevent SSRF
function validateUrl(raw: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid URL: ${raw}`);
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only HTTP/HTTPS URLs are supported");
  }
  const h = parsed.hostname;
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    /^10\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    /^192\.168\./.test(h)
  ) {
    throw new Error("Private/loopback addresses are not allowed");
  }
  return parsed;
}

export function registerGetArtworkImageBase64(server: McpServer): void {
  server.tool(
    "get_artwork_image_base64",
    [
      "Fetch an artwork image from a URL and return it as a base64-encoded string",
      "together with its MIME type and attribution.",
      "Pass the imageUrl from search_artwork or get_artwork_by_id.",
      "For large Met Museum images prefer thumbnailUrl to stay under the 12 MB limit.",
      "The base64 string can be used directly with PowerPoint Office.js insertImage.",
    ].join(" "),
    {
      imageUrl: z
        .string()
        .url()
        .describe("Direct URL to the artwork image (HTTP/HTTPS)"),
      attribution: z
        .string()
        .optional()
        .describe("Attribution text to attach to the returned payload"),
    },
    async ({ imageUrl, attribution }) => {
      try {
        validateUrl(imageUrl);
      } catch (err) {
        return {
          isError: true,
          content: [{ type: "text", text: String(err) }],
        };
      }

      type FetchOk = { buffer: ArrayBuffer; mimeType: string };

      let fetched: FetchOk;
      try {
        const res = await fetch(imageUrl, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT),
          headers: { "User-Agent": "artwork-search-mcp/1.0 (public domain image fetcher)" },
        });
        if (!res.ok) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `Image fetch failed: HTTP ${res.status} ${res.statusText} — ${imageUrl}`,
              },
            ],
          };
        }
        const raw = res.headers.get("content-type") ?? "image/jpeg";
        const mimeType = raw.split(";")[0].trim();
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > MAX_BYTES) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `Image too large (${(buffer.byteLength / 1_048_576).toFixed(1)} MB). Use thumbnailUrl instead.`,
              },
            ],
          };
        }
        fetched = { buffer, mimeType };
      } catch (err) {
        return {
          isError: true,
          content: [{ type: "text", text: `Failed to fetch image: ${String(err)}` }],
        };
      }

      const { buffer, mimeType } = fetched;
      const base64 = Buffer.from(buffer).toString("base64");
      const meta = {
        mimeType,
        attribution: attribution ?? "",
        sourceUrl: imageUrl,
        sizeBytes: buffer.byteLength,
      };

      return {
        content: [
          // Image content lets Claude see the artwork and confirm it's appropriate
          {
            type: "image",
            data: base64,
            mimeType: mimeType as `image/${string}`,
          },
          // Text payload carries the base64 + metadata for Office.js insertion
          {
            type: "text",
            text: JSON.stringify({ ...meta, base64 }),
          },
        ],
      };
    }
  );
}
