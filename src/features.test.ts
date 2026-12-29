import { describe, expect, it } from "vitest";
import { createDemoCells, DEFAULT_WEIGHTS, factorContributions, rankCells, weightWarnings } from "./analysis";
import type { FactorId } from "./analysis";
import { buildDischargeSeries, compareSnapshot } from "./discharge";
import { exportObservations, isValidIsoDate, parseDischargeInput, previewObservationImport, STORAGE_KEY, validateObservation } from "./fieldData";
import type { FieldObservation } from "./fieldData";
import { approximateExtentKm, filterPoints, fitProjection, pointBounds, prepareExplorerPoints } from "./points";
import { buildRunReport } from "./report";
import { compareScenarios } from "./scenarios";
import { loadObservations, loadSettings, OBSERVATIONS_KEY, saveObservations, saveSettings, SETTINGS_KEY } from "./storage";
import type { KeyValueStore } from "./storage";
import { parseSpatialFile } from "./upload";

const ALL: FactorId[] = ["slope", "geology", "rainfall", "landCover"];

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}

function record(overrides: Partial<FieldObservation> = {}): FieldObservation {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    kind: "Discharge measurement",
    date: "2026-01-10",
    gridCell: "cell-2-2",
    notes: "Flow at outlet",
    dischargeLpm: 8,
    analysisScore: 70,
    dataCoverage: 1,
    consent: "Not collected",
    createdAt: "2026-01-10T08:00:00.000Z",
    ...overrides,
  };
}

describe("imported point explorer data flow", () => {
  const geojson = JSON.stringify({
    type: "FeatureCollection",
    features: [
      { type: "Feature", id: "a", properties: { name: "Spring A", flow: "seasonal", nested: { x: 1 }, note: "<b>x</b>" }, geometry: { type: "Point", coordinates: [85.3, 27.7] } },
      { type: "Feature", id: "b", properties: { label: "Spring B" }, geometry: { type: "Point", coordinates: [85.4, 27.8] } },
      { type: "Feature", id: "c", properties: {}, geometry: { type: "Point", coordinates: [85.3, 27.7] } },
    ],
  });

  it("keeps safe primitive attributes as text and summarises nested values", () => {
    const { points } = parseSpatialFile("springs.geojson", geojson, geojson.length);
    expect(points[0].attributes).toEqual({ flow: "seasonal", nested: "[object omitted]", note: "<b>x</b>" });
    expect(points[1].label).toBe("Spring B");
    expect(points[0].sourceName).toBe("springs.geojson");
  });

  it("reads extra CSV columns as attributes", () => {
    const csv = "name,longitude,latitude,crs,village_code\nSeep 1,85.1,27.1,EPSG:4326,V12";
    const { points } = parseSpatialFile("pts.csv", csv, csv.length);
    expect(points[0].attributes).toEqual({ village_code: "V12" });
  });

  it("counts duplicates across files, computes bounds, and fits a projection inside the viewport", () => {
    const first = parseSpatialFile("springs.geojson", geojson, geojson.length).points;
    const csv = "longitude,latitude,crs\n85.4,27.8,EPSG:4326";
    const second = parseSpatialFile("more.csv", csv, csv.length).points;
    const explorer = prepareExplorerPoints([...first, ...second]);
    expect(explorer.map((point) => point.duplicateCount)).toEqual([1, 1, 1, 1]);
    expect(new Set(explorer.map((point) => point.key)).size).toBe(4);
    const bounds = pointBounds(explorer)!;
    expect(bounds).toEqual({ minLon: 85.3, maxLon: 85.4, minLat: 27.7, maxLat: 27.8 });
    const projection = fitProjection(bounds, 600, 400, 20);
    explorer.forEach((point) => {
      const [x, y] = projection.project(point.longitude, point.latitude);
      expect(x).toBeGreaterThanOrEqual(20); expect(x).toBeLessThanOrEqual(580);
      expect(y).toBeGreaterThanOrEqual(20); expect(y).toBeLessThanOrEqual(380);
    });
    // north is up
    expect(projection.project(85.3, 27.8)[1]).toBeLessThan(projection.project(85.3, 27.7)[1]);
    expect(approximateExtentKm(bounds).heightKm).toBeCloseTo(11.13, 1);
    expect(filterPoints(explorer, "seasonal", "all")).toHaveLength(1);
    expect(filterPoints(explorer, "", "more.csv")).toHaveLength(1);
  });

  it("handles a single point without dividing by zero", () => {
    const projection = fitProjection(pointBounds([{ longitude: 10, latitude: 10 }])!, 100, 100);
    expect(projection.project(10, 10)).toEqual([50, 50]);
    expect(pointBounds([])).toBeNull();
  });
});

describe("scenario comparison", () => {
  it("reports per-factor coverage and rank changes under the same weights", () => {
    const comparison = compareScenarios(DEFAULT_WEIGHTS, ALL);
    expect(comparison.complete.factorCoverage.rainfall).toBe(1);
    expect(comparison.incomplete.factorCoverage.rainfall).toBeCloseTo(26 / 30);
    expect(comparison.incomplete.factorCoverage.geology).toBeCloseTo(28 / 30);
    expect(comparison.incomplete.meanWeightedCoverage).toBeLessThan(comparison.complete.meanWeightedCoverage);
    expect(comparison.changes).toHaveLength(30);
    const gapCell = comparison.changes.find((change) => change.cellId === "cell-0-4")!;
    expect(gapCell.gapCoverage).toBeCloseTo(0.76);
    expect(gapCell.completeScore).not.toBe(gapCell.gapScore);
    const untouched = comparison.changes.find((change) => change.cellId === "cell-2-2")!;
    expect(untouched.completeScore).toBe(untouched.gapScore);
    expect(comparison.limitations.join(" ")).toContain("synthetic");
  });

  it("removes cells below 50% coverage from the ranking", () => {
    const comparison = compareScenarios(DEFAULT_WEIGHTS, ["rainfall", "slope"]);
    const cell = comparison.changes.find((change) => change.cellId === "cell-0-4")!;
    // rainfall missing → coverage = slope share = 28/52 ≈ 0.54, still ranked
    expect(cell.gapRank).not.toBeNull();
    const rainOnly = compareScenarios(DEFAULT_WEIGHTS, ["rainfall"]).changes.find((change) => change.cellId === "cell-0-4")!;
    expect(rainOnly.gapRank).toBeNull();
    expect(rainOnly.gapScore).toBeNull();
  });
});

describe("factor contributions and warnings", () => {
  it("contribution points sum to the cell score and missing factors are excluded", () => {
    const cell = createDemoCells(true).find((item) => item.id === "cell-0-4")!;
    const ranked = rankCells([cell], DEFAULT_WEIGHTS, ALL)[0];
    const parts = factorContributions(cell, DEFAULT_WEIGHTS, ALL);
    expect(parts.reduce((sum, part) => sum + part.points, 0)).toBeCloseTo(ranked.score!);
    const rain = parts.find((part) => part.factor === "rainfall")!;
    expect(rain.value).toBeNull();
    expect(rain.effectiveWeight).toBe(0);
    expect(rain.normalizedWeight).toBeCloseTo(0.24);
  });

  it("flags zero active factors, all-zero weights, and low coverage", () => {
    const cells = rankCells(createDemoCells(true), DEFAULT_WEIGHTS, ALL);
    expect(weightWarnings(cells, DEFAULT_WEIGHTS, ALL).lowCoverageCells).toBeGreaterThan(0);
    expect(weightWarnings(rankCells(createDemoCells(false), DEFAULT_WEIGHTS, []), DEFAULT_WEIGHTS, []).noActiveFactors).toBe(true);
    const zero = { slope: 0, geology: 0, rainfall: 0, landCover: 0 };
    expect(weightWarnings(cells, zero, ["slope"]).allZeroWeights).toBe(true);
  });
});

describe("analysis run report export", () => {
  it("contains scenario, weights, method, per-cell results, sensitivity, ranking, provenance, and caveats", () => {
    const included = [record({ id: "keep" })];
    const report = buildRunReport({ scenario: "incomplete", weights: DEFAULT_WEIGHTS, activeFactors: ALL, includedObservations: included, importedPointCount: 3, generatedAt: "2026-12-29T00:00:00.000Z" });
    expect(report.generatedAt).toBe("2026-12-29T00:00:00.000Z");
    expect(report.scenario.id).toBe("incomplete");
    expect(report.factors.reduce((sum, factor) => sum + (factor.normalizedWeight ?? 0), 0)).toBeCloseTo(1, 3);
    expect(report.method.missingDataBehavior).toContain("omitted");
    expect(report.method.sensitivity).toContain("not a statistical confidence interval");
    expect(report.cells).toHaveLength(30);
    const gap = report.cells.find((cell) => cell.id === "cell-0-4")!;
    expect(gap.weightedCoverage).toBeCloseTo(0.76);
    expect(gap.sensitivityRange.min).not.toBeNull();
    expect(report.candidateRanking[0].rank).toBe(1);
    expect(report.candidateRanking.every((item, index, list) => index === 0 || list[index - 1].score! >= item.score!)).toBe(true);
    expect(report.dataStatus).toContain("SYNTHETIC");
    expect(report.provenance.importedPoints).toContain("NOT included");
    expect(report.caveats.join(" ")).toContain("not evidence that a site is safe");
    expect(report.fieldObservations.records.map((item) => item.id)).toEqual(["keep"]);
    expect(JSON.stringify(report)).not.toMatch(/ground truth"|validated:/);
  });

  it("includes no field records unless selected and reports null scores when no factor is active", () => {
    const report = buildRunReport({ scenario: "complete", weights: DEFAULT_WEIGHTS, activeFactors: [], includedObservations: [], importedPointCount: 0 });
    expect(report.fieldObservations.records).toEqual([]);
    expect(report.cells.every((cell) => cell.score === null)).toBe(true);
    expect(report.candidateRanking).toEqual([]);
  });

  it("field-only export is labelled unverified and versioned", () => {
    const parsed = JSON.parse(exportObservations([record()], "2026-12-29T00:00:00.000Z"));
    expect(parsed.format).toBe("springwise.field-observations");
    expect(parsed.dataStatus).toContain("not verified");
    expect(parsed.observations).toHaveLength(1);
  });
});

describe("local storage schema, migration, and recovery", () => {
  it("round-trips versioned records", () => {
    const store = new MemoryStore();
    saveObservations(store, [record({ id: "x" })]);
    expect(loadObservations(store)).toMatchObject({ status: "ok", records: [{ id: "x" }] });
  });

  it("migrates the v1 bare array and removes the legacy key", () => {
    const store = new MemoryStore();
    store.setItem(STORAGE_KEY, JSON.stringify([record({ id: "legacy" })]));
    const result = loadObservations(store);
    expect(result.status).toBe("migrated");
    expect(result.records[0].id).toBe("legacy");
    expect(store.getItem(STORAGE_KEY)).toBeNull();
    expect(JSON.parse(store.getItem(OBSERVATIONS_KEY)!).version).toBe(2);
  });

  it("keeps corrupt data untouched and returns it for backup", () => {
    const store = new MemoryStore();
    store.setItem(OBSERVATIONS_KEY, "{not json");
    const result = loadObservations(store);
    expect(result.status).toBe("corrupt");
    expect(result.raw).toBe("{not json");
    expect(store.getItem(OBSERVATIONS_KEY)).toBe("{not json");
    const legacyBad = new MemoryStore();
    legacyBad.setItem(STORAGE_KEY, JSON.stringify([{ id: 1 }]));
    expect(loadObservations(legacyBad).status).toBe("corrupt");
    expect(legacyBad.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("reports a newer schema version as unsupported and invalid records as corrupt", () => {
    const store = new MemoryStore();
    store.setItem(OBSERVATIONS_KEY, JSON.stringify({ schema: "springwise.observations", version: 99, records: [] }));
    expect(loadObservations(store).status).toBe("unsupported");
    store.setItem(OBSERVATIONS_KEY, JSON.stringify({ schema: "springwise.observations", version: 2, records: [{ id: "x" }] }));
    expect(loadObservations(store).status).toBe("corrupt");
  });

  it("validates settings and falls back to defaults with a message", () => {
    const store = new MemoryStore();
    saveSettings(store, { scenario: "incomplete", weights: { ...DEFAULT_WEIGHTS, rainfall: 5 }, activeFactors: ["slope"] });
    expect(loadSettings(store).settings).toEqual({ scenario: "incomplete", weights: { ...DEFAULT_WEIGHTS, rainfall: 5 }, activeFactors: ["slope"] });
    store.setItem(SETTINGS_KEY, JSON.stringify({ version: 1, settings: { scenario: "mars", weights: {}, activeFactors: [] } }));
    const fallback = loadSettings(store);
    expect(fallback.settings.scenario).toBe("complete");
    expect(fallback.message).toContain("defaults");
  });
});

describe("field observation validation and restore", () => {
  const base = { kind: "Discharge measurement" as const, date: "2026-01-10", gridCell: "cell-1-1", notes: "Flow", dischargeLpm: "8.5" };

  it("rejects impossible and future dates", () => {
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(validateObservation({ ...base, date: "2026-02-30" }, "2026-12-29")).toContain("calendar date");
    expect(validateObservation({ ...base, date: "2027-01-01" }, "2026-12-29")).toContain("future");
    expect(validateObservation({ ...base, date: "1900-01-01" }, "2026-12-29")).toContain("1950");
  });

  it("rejects discharge input that would need coercion", () => {
    expect(parseDischargeInput("8.5")).toBe(8.5);
    ["1e3", "8,5", " 8", "8 L", "0x10", ""].forEach((value) => expect(parseDischargeInput(value)).toBeNull());
    expect(validateObservation({ ...base, dischargeLpm: "1e3" }, "2026-12-29")).toContain("plain number");
    expect(validateObservation({ ...base, dischargeLpm: "0" }, "2026-12-29")).toContain("greater than 0");
  });

  it("previews restore with duplicate and invalid handling", () => {
    const existing = [record({ id: "a" })];
    const file = exportObservations([record({ id: "a" }), record({ id: "b" }), record({ id: "b" }), { ...record({ id: "c" }), date: "2026-02-30" }]);
    const preview = previewObservationImport(file, existing);
    expect(preview.incoming.map((item) => item.id)).toEqual(["b"]);
    expect(preview.duplicates.map((item) => item.id)).toEqual(["a", "b"]);
    expect(preview.invalidCount).toBe(1);
    expect(() => previewObservationImport("{}", [])).toThrow("observations");
  });
});

describe("discharge history", () => {
  it("groups by cell, sorts by date, and flags long gaps", () => {
    const series = buildDischargeSeries([
      record({ id: "3", date: "2026-06-01", dischargeLpm: 4 }),
      record({ id: "1", date: "2026-01-01", dischargeLpm: 10 }),
      record({ id: "2", date: "2026-01-20", dischargeLpm: 9 }),
      record({ id: "x", gridCell: "cell-0-0", date: "2026-02-01", dischargeLpm: 2 }),
      record({ id: "note", kind: "Spring condition", dischargeLpm: undefined }),
    ]);
    expect(series).toHaveLength(2);
    const main = series[0];
    expect(main.gridCell).toBe("cell-2-2");
    expect(main.points.map((point) => point.id)).toEqual(["1", "2", "3"]);
    expect(main.points.map((point) => point.daysSincePrevious)).toEqual([null, 19, 132]);
    expect(main.points.map((point) => point.gapBefore)).toEqual([false, false, true]);
    expect(main.gapCount).toBe(1);
    expect([main.min, main.max]).toEqual([4, 10]);
  });

  it("compares a saved snapshot with the current analysis", () => {
    const cmp = compareSnapshot(record({ analysisScore: 70, dataCoverage: 0.76, scenario: "incomplete" }), { score: 74.5, coverage: 1 }, "complete");
    expect(cmp.scoreDelta).toBeCloseTo(4.5);
    expect(cmp.sameScenario).toBe(false);
    expect(compareSnapshot(record({ analysisScore: null }), { score: 60, coverage: 1 }, "complete").scoreDelta).toBeNull();
  });
});
