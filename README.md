# Springwise

A browser-based planning workspace for picking where spring revival and recharge work could start in a hill catchment, and for logging what field teams see at those springs.

Built for Smart India Hackathon, problem statement 26240: "AI-Based Spring Revival and Recharge Planning for Tribal Areas".

**Live demo:** https://assrar2007.github.io/26240-sih/

> This is a decision-support demo, not a hydrogeological model. Every factor layer, spring point and scenario is synthetic. Scores rank cells against each other; they are not recharge probabilities or springshed boundaries. There is no hazard or landslide layer, so a missing warning does not mean a site is safe. Field assessment by a qualified hydrogeologist is still needed.

## Why

Springs in hill and tribal areas are drying up, and recharge structures only help if they go in the right place. Deciding where usually means combining terrain, geology, rainfall and land cover, then checking on the ground. We wanted to show that loop in one tool: rank candidate cells, be open about missing data, and keep field notes next to the analysis that prompted them.

## What you can do

- **Overview** – see the top five candidate cells, key numbers and the limits of the method.
- **Suitability analysis** – change factor weights and switch factors on or off, then watch the Leaflet map, cell grid and candidate table update. Click a cell to see how much each factor contributed to its score and how sensitive its rank is to the weights.
- **Compare scenarios** – put the baseline next to a "data gaps" scenario (some rainfall and geology cells removed) and see which ranks and scores move.
- **Data sources** – check where each layer comes from, and import GeoJSON or CSV spring points (WGS84) to browse them in a point explorer.
- **Field observations** – record visits with date, cell, notes, optional discharge (L/min) and optional GPS, and view a discharge history chart per cell.
- **Reports** – export a JSON run report (weights, method, per-cell scores, ranking and any field records you choose) or just the field records.

## How it works

- Scoring is a weighted overlay of four proxies on a 6 x 5 grid: terrain position, geology, rainfall and land cover. Active weights are rescaled to 100%.
- Missing values are left out of a cell's average, not counted as zero. Cells below 75% weighted coverage are flagged, and only cells with at least 50% coverage are ranked.
- Sensitivity nudges each weight by ±20% one at a time and renormalises. It is a local check, not a confidence interval.
- Imported points are kept in memory for the session and are never scored against the synthetic grid.
- Field records and settings are saved in `localStorage` under versioned keys, with migration from the older format. The field page can restore from an export, and it previews new, duplicate and invalid records before saving anything.
- In production builds a service worker caches the app shell, so the app reopens offline after one online visit. Nothing is synced to a server.

All the scoring, storage, validation and report logic is plain TypeScript in `src/` with no React, and the tests call it directly.

## Tech stack

React 19 · TypeScript · Vite 7 · Leaflet / react-leaflet · lucide-react · Vitest

## Run locally

Needs Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev       # dev server (service worker off)
npm test          # Vitest unit tests
npm run build     # typecheck + production build to dist/
npm run preview   # serve the build (service worker on)
```

The build uses a relative base and hash routing, so `dist/` works from any static host or sub-path. Pushes to `main` build and deploy to GitHub Pages through `.github/workflows/deploy.yml`.

## Project layout

```
src/
  analysis.ts, scenarios.ts   scoring, ranking, sensitivity, scenario comparison
  fieldData.ts, discharge.ts  field record validation, discharge series
  storage.ts, report.ts       localStorage envelopes, JSON exports
  upload.ts, points.ts        GeoJSON/CSV import and point explorer data
  features/                   overview, analysis, sources, field, reports views
public/                       service worker, manifest, icon
```

## Status and limits

- Prototype for SIH. No real DEM, raster or project area; all analysis inputs are generated in code.
- No hazard, tenure or ecological constraint layers, and no model validation or accuracy figures.
- The CSV importer is a plain comma split, so quoted commas aren't supported. Imports are capped at 2 MB and 5,000 points.
- Field records are unverified user input. GPS is stored unencrypted and included in exports. The consent field is just a label.
- No accounts, encryption, sync or server.

## Author

Mohammed Assrarullah ([@Assrar2007](https://github.com/Assrar2007)), B.Tech AI & Data Science, BSA Crescent Institute, Chennai.
