import express, { type Request, type Response } from "express";
import cors from "cors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerSearchArtwork } from "./tools/search_artwork.js";
import { registerGetArtworkById } from "./tools/get_artwork_by_id.js";
import { registerGetArtworkImageBase64 } from "./tools/get_artwork_image_base64.js";

// ---------------------------------------------------------------------------
// MCP server factory — called once per HTTP request (stateless pattern)
// ---------------------------------------------------------------------------
function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "artwork-search-mcp",
    version: "1.0.0",
  });
  registerSearchArtwork(server);
  registerGetArtworkById(server);
  registerGetArtworkImageBase64(server);
  return server;
}

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------
const app = express();

app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Mcp-Session-Id"],
    exposedHeaders: ["Mcp-Session-Id"],
  })
);
app.use(express.json({ limit: "2mb" }));

// Health / readiness probe
app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", server: "artwork-search-mcp", version: "1.0.0" });
});

// MCP endpoint — stateless: a fresh server + transport is created per request
app.post("/mcp", async (req: Request, res: Response) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless — no persistent sessions
  });

  const server = createMcpServer();

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
    res.on("finish", () => {
      transport.close().catch(() => undefined);
    });
  } catch (err) {
    console.error("MCP request error:", err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  }
});

// Stateless mode does not support SSE or session deletion
app.get("/mcp", (_req: Request, res: Response) => {
  res.status(405).json({ error: "Use POST /mcp for MCP requests (stateless mode)" });
});

app.delete("/mcp", (_req: Request, res: Response) => {
  res.status(405).json({ error: "Stateless mode has no sessions to delete" });
});

const PORT = parseInt(process.env.PORT ?? "3000", 10);
app.listen(PORT, () => {
  console.log(`Artwork Search MCP server running on http://localhost:${PORT}`);
  console.log(`  POST  http://localhost:${PORT}/mcp   — MCP endpoint`);
  console.log(`  GET   http://localhost:${PORT}/health — health check`);
});
