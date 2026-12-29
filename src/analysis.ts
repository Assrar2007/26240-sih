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
