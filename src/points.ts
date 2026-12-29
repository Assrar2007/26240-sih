import type { ImportedPoint } from "./upload";

export interface ExplorerPoint extends ImportedPoint {
  key: string;
  /** Number of other imported points sharing coordinates rounded to 6 decimals (any file). */
  duplicateCount: number;
}

export interface PointBounds {
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
}

export function coordinateKey(point: Pick<ImportedPoint, "longitude" | "latitude">): string {
  return `${point.longitude.toFixed(6)},${point.latitude.toFixed(6)}`;
}

/** Give each imported point a stable unique key and duplicate count across all imported files. */
export function prepareExplorerPoints(points: ImportedPoint[]): ExplorerPoint[] {
  const counts = new Map<string, number>();
  points.forEach((point) => counts.set(coordinateKey(point), (counts.get(coordinateKey(point)) ?? 0) + 1));
  return points.map((point, index) => ({
    ...point,
    key: `${point.sourceName}::${point.id}::${index}`,
    duplicateCount: (counts.get(coordinateKey(point)) ?? 1) - 1,
  }));
}

export function pointBounds(points: Array<Pick<ImportedPoint, "longitude" | "latitude">>): PointBounds | null {
  if (!points.length) return null;
  return points.reduce<PointBounds>((bounds, point) => ({
    minLon: Math.min(bounds.minLon, point.longitude),
    maxLon: Math.max(bounds.maxLon, point.longitude),
    minLat: Math.min(bounds.minLat, point.latitude),
    maxLat: Math.max(bounds.maxLat, point.latitude),
  }), { minLon: Infinity, maxLon: -Infinity, minLat: Infinity, maxLat: -Infinity });
}

/**
 * Fit WGS84 points into a width × height viewport using an equirectangular projection with
 * cos(mean latitude) longitude scaling so local shapes are not stretched. Returns a projector.
 * This is a display transform only; no reprojection of stored coordinates happens.
 */
export function fitProjection(bounds: PointBounds, width: number, height: number, padding = 32) {
  const meanLat = (bounds.minLat + bounds.maxLat) / 2;
  const lonScale = Math.max(0.01, Math.cos((meanLat * Math.PI) / 180));
  // Give a minimum span (≈ 0.002°, a couple hundred metres) so a single point or a tight cluster is not infinitely zoomed.
  const spanX = Math.max((bounds.maxLon - bounds.minLon) * lonScale, 0.002);
  const spanY = Math.max(bounds.maxLat - bounds.minLat, 0.002);
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);
  const centerLon = (bounds.minLon + bounds.maxLon) / 2;
  const centerLat = (bounds.minLat + bounds.maxLat) / 2;
  return {
    scale,
    project(longitude: number, latitude: number): [number, number] {
      return [
        width / 2 + (longitude - centerLon) * lonScale * scale,
        height / 2 - (latitude - centerLat) * scale,
      ];
    },
  };
}

/** Approximate ground extent in km of the bounds (spherical approximation, for orientation only). */
export function approximateExtentKm(bounds: PointBounds): { widthKm: number; heightKm: number } {
  const meanLat = (bounds.minLat + bounds.maxLat) / 2;
  const kmPerDegree = 111.32;
  return {
    widthKm: (bounds.maxLon - bounds.minLon) * kmPerDegree * Math.cos((meanLat * Math.PI) / 180),
    heightKm: (bounds.maxLat - bounds.minLat) * kmPerDegree,
  };
}

export function filterPoints(points: ExplorerPoint[], query: string, source: string): ExplorerPoint[] {
  const q = query.trim().toLowerCase();
  return points.filter((point) => (source === "all" || point.sourceName === source)
    && (!q || point.label.toLowerCase().includes(q) || Object.values(point.attributes).some((value) => value.toLowerCase().includes(q))));
}
