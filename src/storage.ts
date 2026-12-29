import { FACTORS, DEFAULT_WEIGHTS } from "./analysis";
import type { FactorId } from "./analysis";
import { isFieldObservation, STORAGE_KEY as LEGACY_OBSERVATIONS_KEY } from "./fieldData";
import type { FieldObservation, ScenarioId } from "./fieldData";

/**
 * Versioned localStorage envelopes. Plain, unencrypted browser storage on this device only:
 * no sync, no secure storage, no authentication.
 */
export const OBSERVATIONS_KEY = "springwise.observations";
export const SETTINGS_KEY = "springwise.settings";
export const OBSERVATIONS_SCHEMA_VERSION = 2;
export const SETTINGS_SCHEMA_VERSION = 1;

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadStatus = "empty" | "ok" | "migrated" | "corrupt" | "unsupported";

export interface ObservationLoad {
  status: LoadStatus;
  records: FieldObservation[];
  /** Raw stored text when it could not be read, so the user can download it before resetting. */
  raw?: string;
  message?: string;
}

interface ObservationEnvelope {
  schema: "springwise.observations";
  version: number;
  savedAt: string;
  records: FieldObservation[];
}

export function loadObservations(store: KeyValueStore): ObservationLoad {
  const raw = store.getItem(OBSERVATIONS_KEY);
  if (raw === null) return migrateLegacy(store);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "corrupt", records: [], raw, message: "Saved field records could not be parsed (corrupt JSON)." };
  }
  if (typeof parsed !== "object" || parsed === null || (parsed as Record<string, unknown>).schema !== "springwise.observations") {
    return { status: "corrupt", records: [], raw, message: "Saved field records are not in a recognised Springwise format." };
  }
  const envelope = parsed as Partial<ObservationEnvelope>;
  if (typeof envelope.version !== "number" || envelope.version > OBSERVATIONS_SCHEMA_VERSION) {
    return { status: "unsupported", records: [], raw, message: `Saved field records use schema version ${String(envelope.version)}, which this app version cannot read.` };
  }
  if (!Array.isArray(envelope.records) || !envelope.records.every(isFieldObservation)) {
    return { status: "corrupt", records: [], raw, message: "One or more saved field records failed validation." };
  }
  return { status: "ok", records: envelope.records };
}

function migrateLegacy(store: KeyValueStore): ObservationLoad {
  const legacy = store.getItem(LEGACY_OBSERVATIONS_KEY);
  if (legacy === null) return { status: "empty", records: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(legacy);
  } catch {
    return { status: "corrupt", records: [], raw: legacy, message: "Legacy (v1) field records could not be parsed." };
  }
  if (!Array.isArray(parsed) || !parsed.every(isFieldObservation)) {
    return { status: "corrupt", records: [], raw: legacy, message: "Legacy (v1) field records failed validation and were not migrated." };
  }
  // Write the new envelope first; only remove the legacy key once the write succeeded.
  saveObservations(store, parsed);
  store.removeItem(LEGACY_OBSERVATIONS_KEY);
  return { status: "migrated", records: parsed, message: `${parsed.length} field record(s) migrated from storage format v1 to v${OBSERVATIONS_SCHEMA_VERSION}.` };
}

export function saveObservations(store: KeyValueStore, records: FieldObservation[], now = new Date().toISOString()): void {
  const envelope: ObservationEnvelope = { schema: "springwise.observations", version: OBSERVATIONS_SCHEMA_VERSION, savedAt: now, records };
  store.setItem(OBSERVATIONS_KEY, JSON.stringify(envelope));
}

export function clearObservations(store: KeyValueStore): void {
  store.removeItem(OBSERVATIONS_KEY);
  store.removeItem(LEGACY_OBSERVATIONS_KEY);
}

export interface AnalysisSettings {
  scenario: ScenarioId;
  weights: Record<FactorId, number>;
  activeFactors: FactorId[];
}

export const DEFAULT_SETTINGS: AnalysisSettings = {
  scenario: "complete",
  weights: { ...DEFAULT_WEIGHTS },
  activeFactors: FACTORS.map((factor) => factor.id),
};

/** Returns validated settings, or defaults plus a message if stored settings are unusable. */
export function loadSettings(store: KeyValueStore): { settings: AnalysisSettings; message?: string } {
  const raw = store.getItem(SETTINGS_KEY);
  if (raw === null) return { settings: DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version !== SETTINGS_SCHEMA_VERSION) throw new Error("version");
    const settings = validateSettings(parsed.settings);
    if (!settings) throw new Error("shape");
    return { settings };
  } catch {
    return { settings: DEFAULT_SETTINGS, message: "Saved analysis settings were unreadable or from an unsupported version; defaults were restored." };
  }
}

export function saveSettings(store: KeyValueStore, settings: AnalysisSettings): void {
  store.setItem(SETTINGS_KEY, JSON.stringify({ version: SETTINGS_SCHEMA_VERSION, settings }));
}

export function validateSettings(value: unknown): AnalysisSettings | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const ids = FACTORS.map((factor) => factor.id);
  if (record.scenario !== "complete" && record.scenario !== "incomplete") return null;
  if (!Array.isArray(record.activeFactors) || !record.activeFactors.every((id) => ids.includes(id as FactorId))) return null;
  const weights = record.weights as Record<string, unknown> | undefined;
  if (!weights || !ids.every((id) => typeof weights[id] === "number" && Number.isFinite(weights[id]) && (weights[id] as number) >= 0 && (weights[id] as number) <= 100)) return null;
  return {
    scenario: record.scenario,
    activeFactors: [...new Set(record.activeFactors as FactorId[])],
    weights: Object.fromEntries(ids.map((id) => [id, weights[id] as number])) as Record<FactorId, number>,
  };
}
