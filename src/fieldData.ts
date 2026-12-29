export type ObservationKind = "Spring condition" | "Discharge measurement" | "Terrain / land cover";

export interface FieldObservation {
  id: string;
  kind: ObservationKind;
  date: string;
  gridCell: string;
  notes: string;
  dischargeLpm?: number;
  analysisScore: number | null;
  dataCoverage: number;
  gps?: { latitude: number; longitude: number };
  consent: "Not collected" | "Community consent recorded";
  createdAt: string;
}

export const STORAGE_KEY = "springwise-field-observations-v1";

export function parseObservations(value: string | null): FieldObservation[] {
  if (!value) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error("Saved field records are not in the expected format.");
  if (!parsed.every(isFieldObservation)) throw new Error("One or more saved field records are invalid; export or reset local records.");
  return parsed;
}

export function validateObservation(input: {
  kind: ObservationKind;
  date: string;
  gridCell: string;
  notes: string;
  dischargeLpm: string;
}): string | null {
  if (!input.date || Number.isNaN(Date.parse(input.date))) return "Enter a valid observation date.";
  if (!input.gridCell) return "Select a map grid cell for this observation.";
  if (!input.notes.trim()) return "Add a short observation note.";
  if (input.notes.length > 1000) return "Notes must be 1,000 characters or fewer.";
  if (input.kind === "Discharge measurement") {
    const discharge = Number(input.dischargeLpm);
    if (!input.dischargeLpm || !Number.isFinite(discharge) || discharge <= 0 || discharge > 100000) {
      return "Enter a discharge value greater than 0 and no more than 100,000 L/min.";
    }
  }
  return null;
}

export function exportObservations(observations: FieldObservation[]): string {
  return JSON.stringify({
    dataStatus: "User-entered field records; not verified",
    projectArea: "Synthetic demonstration grid",
    exportedAt: new Date().toISOString(),
    observations,
  }, null, 2);
}

function isFieldObservation(value: unknown): value is FieldObservation {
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
    && (record.dischargeLpm === undefined || typeof record.dischargeLpm === "number")
    && (record.gps === undefined || (typeof record.gps === "object" && record.gps !== null
      && typeof (record.gps as Record<string, unknown>).latitude === "number"
      && typeof (record.gps as Record<string, unknown>).longitude === "number"))
    && (record.consent === "Not collected" || record.consent === "Community consent recorded");
}
