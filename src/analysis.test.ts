import { describe, expect, it } from "vitest";
import { analyzeCells, createDemoCells, DEFAULT_WEIGHTS, normalizeWeights, sensitivityRange } from "./analysis";
import { validateObservation } from "./fieldData";
import { parseSpatialFile } from "./upload";

describe("transparent suitability scoring", () => {
  it("normalizes only selected factors and handles zero weights", () => {
    expect(normalizeWeights(DEFAULT_WEIGHTS, ["slope", "geology"])).toEqual({
      slope: 28 / 58, geology: 30 / 58, rainfall: 0, landCover: 0,
    });
    expect(Object.values(normalizeWeights({ slope: 0, geology: 0, rainfall: 0, landCover: 0 }, ["slope", "geology"])))
      .toEqual([0.5, 0.5, 0, 0]);
  });

  it("keeps missing data out of the score and lowers coverage separately", () => {
    const cell = createDemoCells(true).find((item) => item.row === 0 && item.column === 4)!;
    const result = analyzeCells([cell], DEFAULT_WEIGHTS, ["slope", "geology", "rainfall", "landCover"])[0];
    expect(result.score).not.toBeNull();
    expect(result.coverage).toBe(0.76);
    expect(result.factorScores.rainfall).toBeUndefined();
  });

  it("does not invent a score when every selected factor is absent", () => {
    const cell = createDemoCells(true).find((item) => item.row === 0 && item.column === 4)!;
    expect(analyzeCells([cell], DEFAULT_WEIGHTS, ["rainfall"])[0].score).toBeNull();
  });

  it("reports a deterministic sensitivity range", () => {
    const cell = createDemoCells(false)[12];
    const first = sensitivityRange(cell, DEFAULT_WEIGHTS, ["slope", "geology", "rainfall", "landCover"]);
    expect(first.min).toBeLessThan(first.max!);
    expect(sensitivityRange(cell, DEFAULT_WEIGHTS, ["slope", "geology", "rainfall", "landCover"])).toEqual(first);
  });
});

describe("field observation validation", () => {
  const base = {
    kind: "Discharge measurement" as const,
    date: "2026-01-10",
    gridCell: "cell-1-1",
    notes: "Flow observed at outlet",
    dischargeLpm: "8.5",
  };

  it("requires a bounded, positive discharge for measurement records", () => {
    expect(validateObservation(base)).toBeNull();
    expect(validateObservation({ ...base, dischargeLpm: "-1" })).toContain("discharge");
    expect(validateObservation({ ...base, dischargeLpm: "100001" })).toContain("discharge");
  });
});

describe("point upload validation", () => {
  it("accepts valid WGS84 GeoJSON points and rejects CRS mismatch", () => {
    const geojson = JSON.stringify({
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: { name: "Spring A" }, geometry: { type: "Point", coordinates: [85, 27] } }],
    });
    expect(parseSpatialFile("points.geojson", geojson, geojson.length).points).toHaveLength(1);
    expect(() => parseSpatialFile("bad.geojson", JSON.stringify({
      type: "FeatureCollection",
      crs: { properties: { name: "EPSG:32645" } },
      features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [85, 27] } }],
    }), 100)).toThrow("Only WGS84");
  });

  it("reports duplicate point coordinates and rejects empty or non-point GeoJSON", () => {
    const duplicatePoints = JSON.stringify({
      type: "FeatureCollection",
      features: [1, 2].map((id) => ({
        type: "Feature", id, properties: {}, geometry: { type: "Point", coordinates: [85, 27] },
      })),
    });
    expect(parseSpatialFile("duplicate.geojson", duplicatePoints, duplicatePoints.length).warning).toContain("1 duplicate coordinate");
    expect(() => parseSpatialFile("empty.geojson", JSON.stringify({ type: "FeatureCollection", features: [] }), 50))
      .toThrow("FeatureCollection");
    const polygon = JSON.stringify({
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [] } }],
    });
    expect(() => parseSpatialFile("polygon.geojson", polygon, polygon.length)).toThrow("not a Point");
  });

  it("requires CSV points to declare the supported CRS", () => {
    expect(() => parseSpatialFile("points.csv", "longitude,latitude,crs\n85,27,EPSG:32645", 40))
      .toThrow("EPSG:4326");
  });

  it("rejects unsupported file types and oversized uploads", () => {
    expect(() => parseSpatialFile("layers.tif", "", 0)).toThrow("Supported formats");
    expect(() => parseSpatialFile("points.csv", "", 3 * 1024 * 1024)).toThrow("2 MB");
  });
});
