# Springwise — springshed planning prototype

An evidence-aware, local-only web prototype for SIH problem 26240, “AI-Based Spring Revival and Recharge Planning for Tribal Areas.” This is a decision-support demonstration, not a hydrogeological model or a field-ready planning product.

## Current project status

The workspace was empty before this prototype was created: there was no existing application, repository history, spatial dataset, deployment configuration, or test suite. The current implementation is a React/TypeScript + Vite single-page app. It uses a local Leaflet schematic (no external basemap), synthetic inputs, browser-local field records, and no backend or external service.

### Implemented workflow

- Choose a complete synthetic scenario or one with explicit factor-data gaps.
- Toggle schematic map layers, inspect synthetic spring points, search grid cells, and view factor scores and coverage. The map intentionally has no geographic scale.
- Select factors, adjust their weights, inspect normalized weights, and see score sensitivity when each active weight changes by ±20%.
- Review relative-priority grid cells with supporting proxy scores, missing-data coverage, and field-review cautions.
- Record a dated field note or discharge measurement, optionally attach browser GPS after granting permission, and save the current analysis score/coverage snapshot.
- Review later observations against the saved analysis snapshot; export locally saved records as JSON; reset and delete local records after confirmation.
- Import bounded GeoJSON Point FeatureCollections and simple CSV point files. Import accepts WGS84 (`EPSG:4326`) coordinates only, reports duplicates, and rejects unsupported CRS/geometry. Imported points are listed but deliberately are not scored or overlaid on the non-geographic demo grid.
- The responsive interface is English-only; no unreviewed translations are presented.

### Data inventory and provenance

There are no public or field datasets in this project. Every factor value, spring point, drainage line, grid cell, and scenario is programmatically generated for demonstration and is labeled synthetic in the interface and export. The 6 × 5 grid is an abstract schematic with no geographic CRS, real elevation, map scale, or known resolution. The “complete” scenario means only that its synthetic grid has values; the “data gaps” scenario deliberately omits some synthetic rainfall/geology cells.

Uploaded points are user-provided, kept in app memory for the current page session, and are not uploaded to a server. The importer checks file size (2 MB), feature count (5,000), point geometry, declared CRS, coordinate range, and duplicate coordinates. It does not reproject, interpret field attributes, infer point validity within a project boundary, assess resolution, or add imported points to analysis. Raster formats, polygons, line features, and factor-layer uploads are not supported.

## Analysis method and limitations

The baseline is a transparent weighted multi-criteria overlay. Active factor weights are normalized to sum to 100%. For each grid cell, available factor scores are averaged using their normalized weights; missing factors are omitted from that cell’s numerator and denominator. Weighted data coverage is reported separately as the sum of normalized weights for available active factors. A cell without any available active factor receives no score. Candidate cells are a relative review queue, not probabilities or confirmed recharge zones.

Sensitivity ranges are deterministic score ranges from perturbing each active factor’s input weight by ±20% individually and renormalizing. This is a simple local sensitivity check, not statistical uncertainty or a confidence interval. Terrain, geology, rainfall, and land-cover values are illustrative proxies; the app does not derive terrain metrics from a DEM, process raster data, use labeled outcomes, train an AI/ML model, or estimate recharge/discharge.

No landslide, hazard, tenure, ecological, infrastructure, or construction constraints are supplied or inferred. Missing hazard information is not evidence of safety. Candidate areas require qualified hydrogeologist review, local knowledge, suitable verified spatial layers, and field validation before any intervention decision. No construction dimensions, works specifications, recharge guarantees, or real-world model accuracy are produced.

## Local setup

Requirements: Node.js 20.19+ (or 22.12+) and npm.

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite. The map, inputs, fonts, and analysis are local; no tile server, API key, or network basemap is needed after dependencies are installed.

## Input format details

### GeoJSON

- A non-empty `FeatureCollection` with `Point` features only.
- Coordinates must be `[longitude, latitude]` in WGS84 / `EPSG:4326`; an absent CRS follows RFC 7946’s WGS84 convention. If a CRS is declared, only `EPSG:4326` and `urn:ogc:def:crs:OGC:1.3:CRS84` are accepted.
- Coordinates outside longitude `[-180, 180]` or latitude `[-90, 90]`, non-point geometries, malformed JSON, and files above 2 MB are rejected.

### CSV

Use a header with `longitude`, `latitude`, and `crs`; every row must declare `EPSG:4326`. An optional `name` or `label` column is shown in the import list. CSV import is a simple comma-separated point reader, not a general GIS table parser.

Imported data is not persisted and is cleared on refresh. No file content or field observation is sent to a remote service.

## Field records and privacy

Field observations, optional discharge values, a user-entered consent status, optional GPS coordinates, and analysis snapshots are stored in this browser’s `localStorage`. The consent status is not verified and is not a consent-management workflow. There is no account, encryption layer, sync, conflict handling, or server-side retention/deletion feature. Records remain until the user resets this demo or clears browser storage; reset asks before removing local records. JSON export is initiated in the browser and labeled as user-entered, unverified data.

Use the observation form only on a device appropriate for local records. Avoid names, personal identifiers, or precise sensitive community information. GPS is opt-in per record and only requested after the user selects “Attach GPS”; the coordinates remain in local browser storage and are included in an export if one is made. This prototype is not an offline-sync or secure field-data platform.

## Validation and production build

```powershell
npm test
npm run build
```

Tests cover weight normalization, no-data scoring/coverage, empty-factor behavior, sensitivity repeatability, discharge validation, upload size/type/CRS checks, and GeoJSON point import.

## Deployment

The production build is a static Vite site:

```powershell
npm run build
npm run preview
```

Deploy the generated `dist/` directory to a static host of your choice; no deployment has been performed. Configure the host to serve `index.html` for the app route. For production use, replace synthetic values with provenance-verified layers, add robust geospatial processing and privacy/access controls, and validate methods with independent field outcomes before presenting model claims.
