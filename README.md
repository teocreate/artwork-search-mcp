# artwork-search-mcp

Remote MCP server that lets Claude search public domain artwork and insert images
into PowerPoint slides via the **Claude for PowerPoint** custom connector feature.

## Tools exposed

| Tool | Description |
|------|-------------|
| `search_artwork` | Search Met Museum, Wikimedia Commons, and Europeana by artist, title, or movement |
| `get_artwork_by_id` | Retrieve full metadata + high-res image URL for a single artwork |
| `get_artwork_image_base64` | Fetch an image and return it as base64 for Office.js insertion |

## Data sources (all public domain, no registration required)

| Source | Coverage | Notes |
|--------|----------|-------|
| [Met Museum Open Access](https://metmuseum.github.io/) | 500 000+ public domain works | No API key needed |
| [Wikimedia Commons](https://www.mediawiki.org/wiki/API:Main_page) | Millions of freely licensed files | Filters on `LicenseShortName` |
| [Europeana](https://apis.europeana.eu/) | 50M+ cultural heritage records | Free API key required for production (see below) |

### Europeana API key

For development the server defaults to the shared `apidemo` key (rate-limited).
Register a free key at <https://apis.europeana.eu/api-key-registration> and set it as an
environment variable before starting the server:

```
EUROPEANA_API_KEY=your_key_here
```

---

## Run locally

### Prerequisites

- Node.js 22+ (or any v18+)
- npm

### Install and start

```bash
cd artwork-search-mcp
npm install
npm run dev          # development — hot-reload via tsx
```

The server listens on **http://localhost:3000** by default.

| Route | Method | Purpose |
|-------|--------|---------|
| `/mcp` | POST | MCP JSON-RPC endpoint |
| `/health` | GET | Readiness probe |

Override the port with `PORT=8080 npm run dev`.

### Build for production

```bash
npm run build        # emits compiled JS to dist/
npm start            # runs dist/index.js
```

---

## Deploy to Railway

1. Push this directory to a GitHub repository.
2. Create a new project on [Railway](https://railway.app/) and link the repo.
3. Railway auto-detects Node.js and runs `npm run build && npm start`.
4. Set the `EUROPEANA_API_KEY` environment variable in the Railway dashboard.
5. Once deployed, copy the public URL (e.g. `https://artwork-search-mcp-production.up.railway.app`).

Your MCP endpoint is `https://<your-railway-url>/mcp`.

---

## Deploy to Render

1. Push this directory to a GitHub repository.
2. Create a new **Web Service** on [Render](https://render.com/), link the repo.
3. Set:
   - **Build command**: `npm install && npm run build`
   - **Start command**: `npm start`
   - **Environment variable**: `EUROPEANA_API_KEY=your_key`
4. Render will assign a URL like `https://artwork-search-mcp.onrender.com`.

Your MCP endpoint is `https://<your-render-url>/mcp`.

---

## Deploy with Docker

```bash
docker build -t artwork-search-mcp .
docker run -p 3000:3000 -e EUROPEANA_API_KEY=your_key artwork-search-mcp
```

---

## Register as a custom connector in Claude for PowerPoint

> Reference: [Get started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

1. Open PowerPoint and click the **Claude** icon in the ribbon to open the sidebar.
2. In the sidebar, click the **Connectors** (plug) icon.
3. Click **Add custom connector**.
4. Enter a name (e.g. `Artwork Search`) and the URL of your deployed server:
   ```
   https://<your-server>/mcp
   ```
5. Click **Connect**. Claude will discover the available tools automatically.

---

## Example conversation after setup

> **User:** Insert a Caspar David Friedrich landscape that fits a Romanticism slide.

Claude will:
1. Call `search_artwork("Caspar David Friedrich landscape", "all")`
2. Review results, pick the best match
3. Call `get_artwork_image_base64(imageUrl, attribution)`
4. Insert the image into the active slide with the attribution caption

---

## Project layout

```
src/
  index.ts                      # Express + MCP server entry point
  tools/
    search_artwork.ts           # search_artwork tool registration
    get_artwork_by_id.ts        # get_artwork_by_id tool registration
    get_artwork_image_base64.ts # get_artwork_image_base64 tool registration
  sources/
    types.ts                    # shared Artwork interface
    met.ts                      # Met Museum Open Access adapter
    wikimedia.ts                # Wikimedia Commons adapter
    europeana.ts                # Europeana adapter
```

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port to listen on |
| `EUROPEANA_API_KEY` | `apidemo` | Europeana API key (get a free key for production use) |
