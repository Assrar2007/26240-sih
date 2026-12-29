export type ObservationKind = "Spring condition" | "Discharge measurement" | "Terrain / land cover";
export type ScenarioId = "complete" | "incomplete";

export interface FieldObservation {
  id: string;
  kind: ObservationKind;
  date: string;
  gridCell: string;
  notes: string;
  dischargeLpm?: number;
  analysisScore: number | null;
  dataCoverage: number;
  /** Scenario active when the snapshot was taken (absent in records saved by v1). */
  scenario?: ScenarioId;
  gps?: { latitude: number; longitude: number };
  consent: "Not collected" | "Community consent recorded";
  createdAt: string;
}

/** Legacy v1 key: a bare JSON array. Current storage lives in storage.ts. */
export const STORAGE_KEY = "springwise-field-observations-v1";

export const OBSERVATION_KINDS: ObservationKind[] = ["Spring condition", "Discharge measurement", "Terrain / land cover"];
export const MAX_DISCHARGE_LPM = 100000;
export const EARLIEST_OBSERVATION_DATE = "1950-01-01";

export function parseObservations(value: string | null): FieldObservation[] {
  if (!value) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error("Saved field records are not in the expected format.");
  if (!parsed.every(isFieldObservation)) throw new Error("One or more saved field records are invalid; export or reset local records.");
  return parsed;
}

/** Strict ISO calendar date check: rejects 2026-02-30, 2026-13-01, and free-form strings. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Accepts plain decimal numbers only (e.g. "8", "8.25"); rejects "1e3", "8,5", "  ", "0x10" rather than coercing them. */
export function parseDischargeInput(value: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(value.trim()) || value.trim() !== value) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function validateObservation(input: {
  kind: ObservationKind;
  date: string;
  gridCell: string;
  notes: string;
  dischargeLpm: string;
}, today: string = localIsoDate(new Date())): string | null {
  if (!input.date || !isValidIsoDate(input.date)) return "Enter a real calendar date (YYYY-MM-DD).";
  if (input.date > today) return "Observation date cannot be in the future.";
  if (input.date < EARLIEST_OBSERVATION_DATE) return "Observation date is before 1950; check the year.";
  if (!input.gridCell) return "Select a map grid cell for this observation.";
  if (!input.notes.trim()) return "Add a short observation note.";
  if (input.notes.length > 1000) return "Notes must be 1,000 characters or fewer.";
  if (input.kind === "Discharge measurement") {
    const discharge = parseDischargeInput(input.dischargeLpm);
    if (discharge === null) return "Enter the discharge as a plain number in L/min (for example 8.5), without units or exponents.";
    if (discharge <= 0 || discharge > MAX_DISCHARGE_LPM) {
      return "Enter a discharge value greater than 0 and no more than 100,000 L/min.";
    }
  }
  return null;
}

export function exportObservations(observations: FieldObservation[], exportedAt = new Date().toISOString()): string {
  return JSON.stringify({
    format: "springwise.field-observations",
    formatVersion: 2,
    dataStatus: "User-entered field records; not verified, not official, not field-validated",
    projectArea: "Synthetic demonstration grid (no geographic CRS)",
    privacyNote: "May contain GPS coordinates captured on the recording device.",
    exportedAt,
    observations,
  }, null, 2);
}

export interface ObservationImportPreview {
  incoming: FieldObservation[];
  duplicates: FieldObservation[];
  invalidCount: number;
}

/**
 * Validate a previously exported field-observation file before restoring it.
 * Records with an id that already exists locally are reported as duplicates and are never overwritten.
 */
export function previewObservationImport(text: string, existing: FieldObservation[]): ObservationImportPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const list = Array.isArray(parsed) ? parsed
    : typeof parsed === "object" && parsed !== null && Array.isArray((parsed as Record<string, unknown>).observations)
      ? (parsed as { observations: unknown[] }).observations : null;
  if (!list) throw new Error("Expected a Springwise field-observation export with an observations list.");
  if (list.length > 5000) throw new Error("File contains more than 5,000 records.");
  const existingIds = new Set(existing.map((record) => record.id));
  const seen = new Set<string>();
  const preview: ObservationImportPreview = { incoming: [], duplicates: [], invalidCount: 0 };
  list.forEach((item) => {
    if (!isFieldObservation(item) || !isValidIsoDate(item.date)) { preview.invalidCount += 1; return; }
    if (existingIds.has(item.id) || seen.has(item.id)) { preview.duplicates.push(item); return; }
    seen.add(item.id);
    preview.incoming.push(item);
  });
  return preview;
}

export function localIsoDate(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function isFieldObservation(value: unknown): value is FieldObservation {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string"
    && (record.kind === "Spring condition" || record.kind === "Discharge measurement" || record.kind === "Terrain / land cover")
    && typeof record.date === "string"
    && typeof record.gridCell === "string"
    && typeof record.notes === "string"
    && typeof record.createdAt === "string"
    && (typeof record.analysisScore === "number" || record.analysisScore === null)
    && typeof record.dataCoverage === "number"
    && (record.dischargeLpm === undefined || (typeof record.dischargeLpm === "number" && Number.isFinite(record.dischargeLpm)))
    && (record.scenario === undefined || record.scenario === "complete" || record.scenario === "incomplete")
    && (record.gps === undefined || (typeof record.gps === "object" && record.gps !== null
      && typeof (record.gps as Record<string, unknown>).latitude === "number"
      && typeof (record.gps as Record<string, unknown>).longitude === "number"))
    && (record.consent === "Not collected" || record.consent === "Community consent recorded");
}
