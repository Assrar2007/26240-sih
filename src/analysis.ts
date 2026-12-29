export type FactorId = "slope" | "geology" | "rainfall" | "landCover";

export type FactorValues = Record<FactorId, number | null>;

export interface GridCell {
  id: string;
  row: number;
  column: number;
  factors: FactorValues;
}

export interface AnalysisCell extends GridCell {
  score: number | null;
  coverage: number;
  factorScores: Partial<Record<FactorId, number>>;
}

export const FACTORS: Array<{
  id: FactorId;
  label: string;
  description: string;
  direction: string;
}> = [
  { id: "slope", label: "Terrain position", description: "Illustrative slope and terrain proxy", direction: "Gentler terrain scores higher" },
  { id: "geology", label: "Geology", description: "Synthetic permeability proxy", direction: "Higher proxy scores higher" },
  { id: "rainfall", label: "Rainfall", description: "Illustrative relative rainfall proxy", direction: "Higher proxy scores higher" },
  { id: "landCover", label: "Land cover", description: "Illustrative infiltration proxy", direction: "Higher proxy scores higher" },
];

export const DEFAULT_WEIGHTS: Record<FactorId, number> = {
  slope: 28,
  geology: 30,
  rainfall: 24,
  landCover: 18,
};

export function createDemoCells(incomplete: boolean): GridCell[] {
  return Array.from({ length: 30 }, (_, index) => {
    const row = Math.floor(index / 6);
    const column = index % 6;
    const ridgeDistance = Math.abs(column - 2.5) + Math.abs(row - 2.1) * 0.75;
    const values: FactorValues = {
      slope: clamp(90 - ridgeDistance * 13 + ((row * 7 + column * 3) % 13)),
      geology: clamp(81 - ridgeDistance * 11 + ((row * 5 + column * 9) % 19)),
      rainfall: clamp(75 - Math.abs(row - 2) * 12 + ((column * 11 + row * 3) % 18)),
      landCover: clamp(68 - Math.abs(column - 1.8) * 9 + ((row * 13 + column * 4) % 21)),
    };
    if (incomplete && ((row === 0 && column >= 3) || (row === 1 && column === 5))) values.rainfall = null;
    if (incomplete && row === 4 && column <= 1) values.geology = null;
    return { id: `cell-${row}-${column}`, row, column, factors: values };
  });
}

export function normalizeWeights(
  weights: Record<FactorId, number>,
  active: FactorId[],
): Record<FactorId, number> {
  const normalized: Record<FactorId, number> = { slope: 0, geology: 0, rainfall: 0, landCover: 0 };
  const total = active.reduce((sum, factor) => sum + Math.max(0, weights[factor]), 0);
  if (!active.length) return normalized;
  if (total === 0) {
    active.forEach((factor) => (normalized[factor] = 1 / active.length));
    return normalized;
  }
  active.forEach((factor) => (normalized[factor] = Math.max(0, weights[factor]) / total));
  return normalized;
}

export function analyzeCells(
  cells: GridCell[],
  weights: Record<FactorId, number>,
  active: FactorId[],
): AnalysisCell[] {
  const normalized = normalizeWeights(weights, active);
  return cells.map((cell) => {
    let weightedScore = 0;
    let availableWeight = 0;
    const factorScores: Partial<Record<FactorId, number>> = {};
    active.forEach((factor) => {
      const value = cell.factors[factor];
      if (value === null || !Number.isFinite(value)) return;
      factorScores[factor] = value;
      weightedScore += value * normalized[factor];
      availableWeight += normalized[factor];
    });
    return {
      ...cell,
      score: availableWeight ? weightedScore / availableWeight : null,
      coverage: availableWeight,
      factorScores,
    };
  });
}

export function sensitivityRange(
  cell: GridCell,
  weights: Record<FactorId, number>,
  active: FactorId[],
): { min: number | null; max: number | null } {
  const baseline = analyzeCells([cell], weights, active)[0];
  if (baseline.score === null) return { min: null, max: null };
  const values = [baseline.score];
  active.forEach((factor) => {
    [-0.2, 0.2].forEach((change) => {
      const perturbed = { ...weights, [factor]: Math.max(0, weights[factor] * (1 + change)) };
      const result = analyzeCells([cell], perturbed, active)[0].score;
      if (result !== null) values.push(result);
    });
  });
  return { min: Math.min(...values), max: Math.max(...values) };
}

export function formatCellName(cell: Pick<GridCell, "row" | "column">): string {
  return `Grid ${String.fromCharCode(65 + cell.column)}${cell.row + 1}`;
}

function clamp(value: number): number {
  return Math.max(5, Math.min(98, value));
}

export const CANDIDATE_MIN_COVERAGE = 0.5;
export const LOW_COVERAGE_THRESHOLD = 0.75;

export const MISSING_DATA_RULE =
  "A missing factor value is omitted from that cell's weighted average (numerator and denominator). It is not scored as zero or as negative evidence. Weighted coverage reports how much of the active weight had data.";

export interface RankedCell extends AnalysisCell {
  rank: number | null;
  sensitivity: { min: number | null; max: number | null };
  eligible: boolean;
}

/** Rank scored cells with ≥ 50% weighted coverage by descending score (ties broken by cell id for determinism). */
export function rankCells(
  cells: GridCell[],
  weights: Record<FactorId, number>,
  active: FactorId[],
): RankedCell[] {
  const analysis = analyzeCells(cells, weights, active);
  const eligible = analysis
    .filter((cell) => cell.score !== null && cell.coverage >= CANDIDATE_MIN_COVERAGE)
    .sort((a, b) => (b.score! - a.score!) || a.id.localeCompare(b.id));
  const ranks = new Map(eligible.map((cell, index) => [cell.id, index + 1]));
  return analysis.map((cell) => ({
    ...cell,
    rank: ranks.get(cell.id) ?? null,
    eligible: ranks.has(cell.id),
    sensitivity: sensitivityRange(cell, weights, active),
  }));
}

export interface FactorContribution {
  factor: FactorId;
  value: number | null;
  normalizedWeight: number;
  /** Share of the available weight used for this cell (renormalized over factors with data). */
  effectiveWeight: number;
  /** Points this factor adds to the cell score: value × effectiveWeight. */
  points: number;
}

export function factorContributions(
  cell: GridCell,
  weights: Record<FactorId, number>,
  active: FactorId[],
): FactorContribution[] {
  const normalized = normalizeWeights(weights, active);
  const available = active.reduce((sum, factor) => sum + (cell.factors[factor] === null ? 0 : normalized[factor]), 0);
  return active.map((factor) => {
    const value = cell.factors[factor];
    const effectiveWeight = value === null || !available ? 0 : normalized[factor] / available;
    return { factor, value, normalizedWeight: normalized[factor], effectiveWeight, points: value === null ? 0 : value * effectiveWeight };
  });
}

export interface WeightWarnings {
  noActiveFactors: boolean;
  allZeroWeights: boolean;
  lowCoverageCells: number;
  unscoredCells: number;
}

export function weightWarnings(cells: AnalysisCell[], weights: Record<FactorId, number>, active: FactorId[]): WeightWarnings {
  return {
    noActiveFactors: active.length === 0,
    allZeroWeights: active.length > 0 && active.every((factor) => weights[factor] <= 0),
    lowCoverageCells: cells.filter((cell) => cell.score !== null && cell.coverage < LOW_COVERAGE_THRESHOLD).length,
    unscoredCells: cells.filter((cell) => cell.score === null).length,
  };
}
