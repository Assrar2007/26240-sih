import type { FieldObservation } from "./fieldData";

export const GAP_THRESHOLD_DAYS = 45;

export interface DischargePoint {
  id: string;
  date: string;
  dischargeLpm: number;
  /** Days since the previous measurement in this series, null for the first. */
  daysSincePrevious: number | null;
  gapBefore: boolean;
}

export interface DischargeSeries {
  gridCell: string;
  points: DischargePoint[];
  min: number;
  max: number;
  firstDate: string;
  lastDate: string;
  gapCount: number;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** Group dated discharge measurements by grid cell, sorted by date, flagging intervals longer than the gap threshold. */
export function buildDischargeSeries(observations: FieldObservation[], gapThresholdDays = GAP_THRESHOLD_DAYS): DischargeSeries[] {
  const byCell = new Map<string, FieldObservation[]>();
  observations
    .filter((record) => record.kind === "Discharge measurement" && typeof record.dischargeLpm === "number")
    .forEach((record) => byCell.set(record.gridCell, [...(byCell.get(record.gridCell) ?? []), record]));
  return [...byCell.entries()].map(([gridCell, records]) => {
    const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    const points = sorted.map((record, index) => {
      const days = index === 0 ? null : daysBetween(sorted[index - 1].date, record.date);
      return { id: record.id, date: record.date, dischargeLpm: record.dischargeLpm!, daysSincePrevious: days, gapBefore: days !== null && days > gapThresholdDays };
    });
    const values = points.map((point) => point.dischargeLpm);
    return {
      gridCell,
      points,
      min: Math.min(...values),
      max: Math.max(...values),
      firstDate: points[0].date,
      lastDate: points[points.length - 1].date,
      gapCount: points.filter((point) => point.gapBefore).length,
    };
  }).sort((a, b) => b.points.length - a.points.length || a.gridCell.localeCompare(b.gridCell));
}

export interface SnapshotComparison {
  savedScore: number | null;
  currentScore: number | null;
  scoreDelta: number | null;
  savedCoverage: number;
  currentCoverage: number;
  sameScenario: boolean | null;
}

export function compareSnapshot(
  record: FieldObservation,
  current: { score: number | null; coverage: number } | undefined,
  currentScenario: string,
): SnapshotComparison {
  const currentScore = current?.score ?? null;
  return {
    savedScore: record.analysisScore,
    currentScore,
    scoreDelta: record.analysisScore !== null && currentScore !== null ? currentScore - record.analysisScore : null,
    savedCoverage: record.dataCoverage,
    currentCoverage: current?.coverage ?? 0,
    sameScenario: record.scenario ? record.scenario === currentScenario : null,
  };
}
