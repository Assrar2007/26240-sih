import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_WEIGHTS, createDemoCells, normalizeWeights, rankCells, weightWarnings } from "../analysis";
import type { FactorId } from "../analysis";
import type { FieldObservation, ScenarioId } from "../fieldData";
import { clearObservations, DEFAULT_SETTINGS, loadObservations, loadSettings, saveObservations, saveSettings } from "../storage";
import type { AnalysisSettings, ObservationLoad } from "../storage";
import type { ImportedPoint } from "../upload";

function browserStore() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function useWorkspace() {
  const store = browserStore();
  const [initial] = useState(() => (store ? loadSettings(store) : { settings: DEFAULT_SETTINGS, message: "Local storage is unavailable in this browser; nothing will be saved." }));
  const [settings, setSettings] = useState<AnalysisSettings>(initial.settings);
  const [settingsMessage, setSettingsMessage] = useState(initial.message ?? "");
  const [load, setLoad] = useState<ObservationLoad>(() => (store ? loadObservations(store) : { status: "empty", records: [] }));
  const [observations, setObservations] = useState<FieldObservation[]>(load.records);
  const [storageError, setStorageError] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [importedPoints, setImportedPoints] = useState<ImportedPoint[]>([]);
  const [selectedId, setSelectedId] = useState("cell-2-2");

  useEffect(() => {
    if (!store) return;
    try {
      saveSettings(store, settings);
    } catch {
      setSettingsMessage("Analysis settings could not be saved on this device (storage full or blocked).");
    }
  }, [settings, store]);

  const grid = useMemo(() => createDemoCells(settings.scenario === "incomplete"), [settings.scenario]);
  const cells = useMemo(() => rankCells(grid, settings.weights, settings.activeFactors), [grid, settings.weights, settings.activeFactors]);
  const normalized = useMemo(() => normalizeWeights(settings.weights, settings.activeFactors), [settings.weights, settings.activeFactors]);
  const warnings = useMemo(() => weightWarnings(cells, settings.weights, settings.activeFactors), [cells, settings.weights, settings.activeFactors]);
  const selectedCell = cells.find((cell) => cell.id === selectedId) ?? cells[0];

  const persist = useCallback((next: FieldObservation[]): boolean => {
    if (!store) {
      setStorageError("Local storage is unavailable; the record was not saved.");
      return false;
    }
    if (load.status === "corrupt" || load.status === "unsupported") {
      setStorageError("Resolve the saved-data problem on the Field page before saving new records, so the unreadable data is not overwritten.");
      return false;
    }
    try {
      saveObservations(store, next);
      setObservations(next);
      setStorageError("");
      setLastSavedAt(new Date().toISOString());
      return true;
    } catch (error) {
      setStorageError(error instanceof Error ? `Could not save on this device: ${error.message}` : "Could not save on this device.");
      return false;
    }
  }, [store, load.status]);

  return {
    settings,
    setScenario: (scenario: ScenarioId) => setSettings((current) => ({ ...current, scenario })),
    setWeight: (factor: FactorId, value: number) => setSettings((current) => ({ ...current, weights: { ...current.weights, [factor]: value } })),
    toggleFactor: (factor: FactorId) => setSettings((current) => ({
      ...current,
      activeFactors: current.activeFactors.includes(factor) ? current.activeFactors.filter((id) => id !== factor) : [...current.activeFactors, factor],
    })),
    resetWeights: () => setSettings((current) => ({ ...current, weights: { ...DEFAULT_WEIGHTS }, activeFactors: DEFAULT_SETTINGS.activeFactors })),
    settingsMessage,
    dismissSettingsMessage: () => setSettingsMessage(""),
    grid,
    cells,
    normalized,
    warnings,
    selectedCell,
    selectCell: setSelectedId,
    observations,
    loadState: load,
    storageAvailable: Boolean(store),
    storageError,
    lastSavedAt,
    addObservation: (record: FieldObservation) => persist([record, ...observations]),
    addObservations: (records: FieldObservation[]) => persist([...records, ...observations]),
    deleteObservation: (id: string) => persist(observations.filter((record) => record.id !== id)),
    clearAllObservations: () => {
      if (!store) return;
      try {
        clearObservations(store);
        setObservations([]);
        setLoad({ status: "empty", records: [] });
        setStorageError("");
      } catch (error) {
        setStorageError(error instanceof Error ? error.message : "Could not clear local records.");
      }
    },
    importedPoints,
    addImportedPoints: (points: ImportedPoint[]) => setImportedPoints((current) => [...current, ...points]),
    removeImportedSource: (source: string) => setImportedPoints((current) => current.filter((point) => point.sourceName !== source)),
    clearImportedPoints: () => setImportedPoints([]),
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
