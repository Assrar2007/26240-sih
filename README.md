# Springwise: springshed planning prototype

A local-only web prototype for SIH problem 26240, "AI-Based Spring Revival and Recharge Planning for Tribal Areas." It is a **decision-support demonstration**. It is not a hydrogeological model and not a field-ready planning product.

- Every factor value, spring point, drainage line, and scenario is **synthetic**.
- Suitability scores are **relative prioritization indicators** within a synthetic 6 × 5 schematic. They are not calibrated recharge probabilities, and they do not mark confirmed springshed boundaries.
- No public dataset is connected. No hazard, landslide, tenure, or ecological layer is supplied. **A missing hazard layer is not evidence that a site is safe.**
- The app gives no construction specifications and makes no recharge guarantees. Qualified hydrogeologists and local field assessment are still required.

## Workspace

The app is a single-page React app with a hash router and five sections. Use the sidebar on desktop or the bottom bar on mobile.

| Section | What it does |
|---|---|
| **Overview** (`#/overview`) | Shows the planning journey, key numbers, the top five candidate cells, and the scientific boundary. |
| **Suitability analysis** (`#/analysis`) | **Map & candidates** tab: factor controls, the Leaflet schematic map, a keyboard-navigable grid, a selected-cell panel, and a sortable, searchable candidate table. **Compare scenarios** tab: the baseline and data-gap scenarios side by side. |
| **Data sources** (`#/sources`) | Provenance table for every layer, the GeoJSON/CSV point importer, and the **imported point explorer**. |
| **Field observations** (`#/field`) | Observation form, discharge history chart, saved records compared with the current analysis, restore from an export, and per-record or full deletion. |
| **Saved analysis & reports** (`#/reports`) | JSON run report export with field records you choose to include, field-only export, and a JSON preview. |

Analysis settings (scenario, weights, active factors) are saved on the device and restored on reload.

## Architecture

```
src/
  analysis.ts      Pure scoring: synthetic grid, weight normalization, weighted overlay, ranking,
                   sensitivity, factor contributions, weight/coverage warnings
  scenarios.ts     Pure baseline-vs-data-gap comparison (per-factor coverage, rank/score changes, limitations)
  report.ts        Pure analysis-run report builder + browser download helper
  fieldData.ts     Observation types, strict date/discharge validation, export, restore preview
  discharge.ts     Discharge time series with gap detection; saved-vs-current snapshot comparison
  storage.ts       Versioned localStorage envelopes, v1 → v2 migration, corrupt/unsupported detection, settings validation
  upload.ts        GeoJSON/CSV WGS84 point parser with safe attribute extraction
  points.ts        Explorer data: duplicate counts, bounds, display projection, filtering
  hooks/           useWorkspace (state + persistence), useHashRoute, useOnlineStatus, useOfflineReadiness
  components/      AppShell (navigation, status bar), shared UI primitives
  features/        overview/, analysis/, sources/, field/, reports/ feature views
public/            sw.js (app-shell service worker), manifest.webmanifest, icon.svg
```

All scoring, comparison, report, storage, validation, and point logic sits in pure modules with no React. The tests exercise those modules directly. No new runtime dependency was added. The stack is React 19, TypeScript, Vite 7, Leaflet/react-leaflet, lucide-react, and Vitest.

## Analysis method

- **Weighted multi-criteria overlay** over four synthetic proxies: terrain position, geology, rainfall, and land cover. For every factor, a higher proxy value scores higher. Each factor's direction is shown next to its weight slider.
- **Normalization:** active input weights (0–60) are rescaled to sum to 100%. If every active weight is 0, active factors are weighted equally and a warning is shown. If no factor is active, nothing is scored and an error is shown.
- **Missing data:** a missing value is left out of that cell's weighted average (numerator and denominator). It is not treated as zero. **Weighted coverage** is the share of active weight that had data. Cells below 75% coverage are dashed and flagged. A cell with no active data gets no score.
- **Candidate ranking:** scored cells with ≥ 50% coverage, sorted by score (ties broken by cell id).
- **Factor contributions:** for the selected cell, contribution points = value × weight used (the active weight spread over the factors that have data). The points add up to the score.
- **Sensitivity:** a *deterministic local weight perturbation*. Each active input weight is changed by ±20% one at a time, then renormalized. This is not statistical confidence or uncertainty.
- **Scenario comparison:** the same weights are applied to the baseline and data-gap grids. The comparison shows per-factor cell coverage, mean weighted coverage, candidate and unscored counts, per-cell rank and score changes, and a list of limitations.

## Data support

### Synthetic layers
Programmatically generated. No source, date, CRS, resolution, or real elevation. The "data gaps" scenario deliberately removes some rainfall and geology cells.

### Imported points (GeoJSON / CSV)
- GeoJSON: a non-empty `FeatureCollection` of `Point` features in WGS84 (`EPSG:4326` / `CRS84`, or no CRS per RFC 7946).
- CSV: header with `longitude`, `latitude`, `crs` (each row must be `EPSG:4326`), an optional `name`/`label`, and extra columns. This is a simple comma splitter. Quoted commas are not supported.
- Limits: 2 MB, 5,000 features, valid coordinate ranges. A file name that is already imported is refused.
- Imported points are held **in memory for the session only**. Nothing is uploaded or persisted.
- **Point explorer:** points are drawn at their real lon/lat in a local SVG plot. The plot uses an equirectangular display with longitude scaled by cos(latitude), fits to the point bounds (optionally the filtered set), and shows an approximate extent in km. It labels points, colours duplicates, and shows a detail panel with coordinates, source file, feature id, duplicate count, and **safe attributes**: primitive values only, at most 12 keys, 120 characters each, rendered as plain text. Nested objects and lists are summarised. An accessible table lists the same points.
- **Imported points are never placed on, scored against, or compared with the synthetic schematic.** The app does not reproject, interpret attributes, or check extent against a project area.
- No basemap or tile server is used, and the explorer makes no network requests.

## Field records and storage

- Each record holds a type, a date, a schematic grid cell, notes, optional discharge (L/min), an unverified consent status, optional GPS, and a snapshot of the cell's score, coverage, and scenario at entry time.
- Validation: dates must be real calendar dates (`2026-02-30` is rejected), not in the future, and not before 1950. Discharge must be a plain decimal number, greater than 0 and no more than 100,000. Inputs like `1e3`, `8,5`, or `8 L` are rejected rather than coerced. If validation fails, the form keeps everything that was entered.
- GPS is requested only when **Attach GPS** is pressed. Coordinates are stored unencrypted in `localStorage` and appear in exports.
- The saved-records table compares each record's snapshot with the current analysis (score delta, coverage, scenario match). A change reflects new weights, factors, or scenario, not anything observed in the field.
- **Discharge history** groups measurements by cell, sorts them by date, breaks the line and shades intervals longer than 45 days, and includes a data table.
- Field records are user-entered and unverified. They are **not ground truth**, and comparing them with scores is not a validation study.
- **Storage format:** `springwise.observations` is a versioned envelope (`version: 2`). Legacy v1 data (a bare array under `springwise-field-observations-v1`) is migrated automatically, and the legacy key is removed only after the new write succeeds. Corrupt or newer-version data is **not** overwritten. The Field page offers a raw backup download and an explicit reset. Settings are stored under `springwise.settings` (`version: 1`) and are validated, with a fallback to defaults and a visible message.
- **Restore:** a field-observation export can be re-imported. Records are schema-validated, a preview shows new, duplicate, and invalid counts, existing IDs are never overwritten, and nothing is saved until you confirm.
- There is no account, encryption, sync, server, or production authentication.

## Exports

| File | Contents |
|---|---|
| `springwise-run-<scenario>-<timestamp>.json` (`format: springwise.analysis-run`) | Scenario and timestamp. Every factor with active flag, input weight, and normalized weight. Method text: score meaning, normalization, missing-data rule, candidate rule, and sensitivity definition. Per-cell score, weighted coverage, rank, sensitivity range, and factor values. Candidate ranking. Provenance status, including the imported-point count, which is explicitly marked as not analysed. Synthetic-data caveats. Only the field records you ticked. |
| `springwise-field-observations.json` (`format: springwise.field-observations`, v2) | All local field records, labelled "not verified, not official, not field-validated", with a GPS privacy note. |

## Offline behavior

- `public/sw.js` is registered **only in production builds**. On first online load, it caches the app shell (`index.html`, manifest, icon). Hashed JS/CSS assets are cached the first time they load. Navigations go network-first with a fallback to the cached shell. Old caches are removed on activation.
- After one successful online visit, the built app can reopen offline. Field records and settings live in `localStorage` either way. The service worker does not sync data or cache third-party requests.
- The status bar shows actual online/offline state (`navigator.onLine`), whether the service worker is controlling the page, and "Saved on this device" after a successful write.
- `manifest.webmanifest` supports installation where the browser allows it. Only an SVG icon is included, so some platforms may not offer installation.

## Accessibility and design

The app has a skip link, landmark navigation with `aria-current`, focus moved to the main region on route change, and visible focus outlines. The schematic map has a keyboard alternative: a grid of cell buttons that you move through with the arrow keys. Tables have sortable headers with `aria-sort`, and tabs use tab roles. Text is 16px base with high-contrast colours. The layout is responsive, with a bottom navigation bar under 960px. Motion is reduced when `prefers-reduced-motion` is set, and there are forced-colors fallbacks.

## Run, test, build

Requirements: Node.js 20.19+ or 22.12+, and npm.

```powershell
npm install
npm run dev        # development server (service worker disabled)
npm test           # Vitest unit tests
npm run build      # tsc -b typecheck + Vite production build to dist/
npm run preview    # serve the production build locally (service worker enabled)
```

There is no lint script. `npm run build` runs the TypeScript project typecheck.

Tests (`src/analysis.test.ts`, `src/features.test.ts`) cover:

- Normalization, missing-data scoring, sensitivity, and upload validation (original suite).
- Point attribute extraction, duplicates, bounds, projection, and filtering.
- Scenario comparison and ranking exclusion.
- Factor contributions and weight warnings.
- Run report contents and the field export.
- Storage round-trip, v1 migration, corrupt/unsupported recovery, and settings fallback.
- Date and discharge validation, and restore preview.
- Discharge series gaps and snapshot comparison.

## Deployment

`npm run build` produces a static site in `dist/` with a relative base (`base: "./"`), so it works from a sub-path. Upload `dist/` to any static host. Routing is hash-based, so no rewrite rules are needed. Serve over HTTPS (or localhost) for the service worker and geolocation to work. No deployment has been performed from this repository.

## Remaining limitations

- All analysis inputs are synthetic. There is no DEM, raster, polygon, or factor-layer import, and no real project area.
- Imported points are explored but deliberately not analysed. There is no reprojection.
- The CSV parser is simple: no quoted fields.
- The consent status is a user-entered label, not a consent-management workflow.
- No hazard or constraint layers. No model validation. No accuracy metrics.
- The prototype has no conflict/sync handling. The earlier README did not include a conflict demonstration, and none is simulated.
