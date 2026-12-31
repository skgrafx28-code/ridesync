# RideSync — Live Group Navigation (Google Maps PWA)

**RideSync** is a cross-platform Progressive Web App (Android, iOS, Windows, Mac) built with React, `@vis.gl/react-google-maps`, and a Node.js WebSocket sync server.

It solves the #1 group riding problem in Google Maps: **when you press Start for turn-by-turn navigation, every friend's live icon, distance away, and compass direction stays visible on your map at all times.**

## Quick Start

1. **Install dependencies** (already done if created by Antigravity):
   ```bash
   npm install
   ```
2. **Add your Google Maps Platform API Key**:
   - Copy `.env.example` to `.env`.
   - Set `VITE_GOOGLE_MAPS_API_KEY=your_key_here`.
   - You can start free with a **Maps Demo Key** at https://mapsplatform.google.com/maps-demo-key?utm_campaign=gmp_git_agentskills_v1 (no billing card required, daily reset limit, prototyping only).
   - Or create a production key at https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_git_agentskills_v1 and enable **Maps JavaScript API**, **Places API (New)**, and **Routes API**.
   - *(Tip: You can also paste your key directly in-app via the Key icon on the top bar for quick browser testing.)*
3. **Run in Development** (starts both WebSocket sync server + Vite UI):
   ```bash
   npm run dev:all
   ```
   Open `http://localhost:5173`.
4. **Run in Production** (single server serving built PWA + WebSockets):
   ```bash
   npm run build
   npm start
   ```
   Open `http://localhost:3001`.

## Sharing With Friends on Real Rides (HTTPS Required for GPS)

Mobile browsers require **HTTPS** for live GPS geolocation (`navigator.geolocation`) and PWA installation. Deploy the included `Dockerfile` or `render.yaml` to any Node host (Render, Railway, Fly.io, Google Cloud Run) so everyone opens the same HTTPS link over 4G/5G:

- **Render.com**: Connect this repo and deploy using `render.yaml` (free tier supported; set `VITE_GOOGLE_MAPS_API_KEY` env var).
- **Docker**:
  ```bash
  docker build --build-arg VITE_GOOGLE_MAPS_API_KEY="YOUR_KEY" -t ridesync .
  docker run -p 3001:3001 ridesync
  ```
- **Quick temporary test tunnel**: Run `npm start` locally and expose port `3001` via Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:3001`) or `ngrok http 3001`.

## Google Maps Platform Notes

- Uses modern zero-legacy APIs only: `AdvancedMarker`, `AutocompleteSuggestion` + `Place.fetchFields()`, and `Route.computeRoutes()`.
- Includes `internalUsageAttributionIds={['gmp_git_agentskills_v1']}` on the `<Map>`.
- Does not cache Google Maps tiles/content in the service worker or persist them on the backend.
- Subject to the [Google Maps Platform Terms of Service](https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_git_agentskills_v1) and [Restricting an API Key](https://docs.cloud.google.com/api-keys/docs/add-restrictions-api-keys?utm_campaign=gmp_git_agentskills_v1).
