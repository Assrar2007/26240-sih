export interface ImportedPoint {
  id: string;
  label: string;
  longitude: number;
  latitude: number;
  sourceName: string;
}

export interface ImportResult {
  points: ImportedPoint[];
  warning: string;
}

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_FEATURES = 5000;

export function parseSpatialFile(fileName: string, text: string, byteLength: number): ImportResult {
  if (byteLength > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 2 MB upload limit.");
  const extension = fileName.split(".").pop()?.toLowerCase();
  if (extension === "geojson" || extension === "json") return parseGeoJson(fileName, text);
  if (extension === "csv") return parseCsv(fileName, text);
  throw new Error("Supported formats are GeoJSON point features and CSV with longitude, latitude, and EPSG:4326 columns.");
}

function parseGeoJson(fileName: string, text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  if (!isRecord(data) || data.type !== "FeatureCollection" || !Array.isArray(data.features) || data.features.length === 0) {
    throw new Error("GeoJSON must be a FeatureCollection containing Point features.");
  }
  const crsName = isRecord(data.crs) && isRecord(data.crs.properties) ? data.crs.properties.name : undefined;
  if (crsName !== undefined && crsName !== "urn:ogc:def:crs:OGC:1.3:CRS84" && crsName !== "EPSG:4326") {
    throw new Error("Only WGS84 / EPSG:4326 GeoJSON is supported. Reproject the data before uploading.");
  }
  if (data.features.length > MAX_FEATURES) throw new Error("File contains more than 5,000 features.");
  const points = data.features.map((feature: unknown, index: number) => {
    if (!isRecord(feature) || feature.type !== "Feature" || !isRecord(feature.geometry) || feature.geometry.type !== "Point") {
      throw new Error(`Feature ${index + 1} is not a Point. This importer accepts point observations only.`);
    }
    const coordinates = feature.geometry.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) throw new Error(`Feature ${index + 1} has invalid coordinates.`);
    if (typeof coordinates[0] !== "number" || typeof coordinates[1] !== "number") {
      throw new Error(`Feature ${index + 1} coordinates must be numeric WGS84 values.`);
    }
    const properties = isRecord(feature.properties) ? feature.properties : {};
    return makePoint(
      String(feature.id ?? index + 1),
      String(properties.name ?? properties.label ?? `Imported point ${index + 1}`),
      Number(coordinates[0]),
      Number(coordinates[1]),
      fileName,
    );
  });
  return { points, warning: duplicateWarning(points) };
}

function parseCsv(fileName: string, text: string): ImportResult {
  const lines = text.trim().replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines.length < 2) throw new Error("CSV must include a header and at least one point.");
  const headers = lines[0].split(",").map((header) => header.trim().toLowerCase());
  const longitudeIndex = headers.indexOf("longitude");
  const latitudeIndex = headers.indexOf("latitude");
  const crsIndex = headers.indexOf("crs");
  const labelIndex = headers.findIndex((header) => ["name", "label"].includes(header));
  if (longitudeIndex < 0 || latitudeIndex < 0 || crsIndex < 0) {
    throw new Error("CSV headers must include longitude, latitude, and crs.");
  }
  if (lines.length - 1 > MAX_FEATURES) throw new Error("File contains more than 5,000 points.");
  const points = lines.slice(1).map((line, index) => {
    const columns = line.split(",").map((column) => column.trim());
    if (columns[crsIndex] !== "EPSG:4326") throw new Error(`Row ${index + 2} must declare EPSG:4326.`);
    if (!columns[longitudeIndex] || !columns[latitudeIndex]) throw new Error(`Row ${index + 2} is missing longitude or latitude.`);
    return makePoint(
      String(index + 1),
      labelIndex >= 0 && columns[labelIndex] ? columns[labelIndex] : `Imported point ${index + 1}`,
      Number(columns[longitudeIndex]),
      Number(columns[latitudeIndex]),
      fileName,
    );
  });
  return { points, warning: duplicateWarning(points) };
}

function makePoint(id: string, label: string, longitude: number, latitude: number, sourceName: string): ImportedPoint {
  if (!label.trim() || !Number.isFinite(longitude) || !Number.isFinite(latitude) || longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
    throw new Error(`Point "${label}" has invalid WGS84 coordinates.`);
  }
  return { id, label, longitude, latitude, sourceName };
}

function duplicateWarning(points: ImportedPoint[]): string {
  const unique = new Set(points.map((point) => `${point.longitude.toFixed(6)},${point.latitude.toFixed(6)}`));
  const duplicates = points.length - unique.size;
  const duplicateNote = duplicates ? ` ${duplicates} duplicate coordinate${duplicates === 1 ? "" : "s"} detected.` : "";
  return `Imported points are validated but are not used in the synthetic suitability score.${duplicateNote} Extent cannot be checked against the schematic demo area.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
