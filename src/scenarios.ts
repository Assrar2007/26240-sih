import { createDemoCells, FACTORS, formatCellName, rankCells } from "./analysis";
import type { FactorId, RankedCell } from "./analysis";
import type { ScenarioId } from "./fieldData";

export const SCENARIOS: Array<{ id: ScenarioId; label: string; summary: string }> = [
  { id: "complete", label: "Upper ridge · baseline", summary: "Every synthetic factor has a value in every cell." },
  { id: "incomplete", label: "Upper ridge · data gaps", summary: "Some synthetic rainfall and geology cells are deliberately missing." },
];

export function scenarioLabel(id: ScenarioId): string {
  return SCENARIOS.find((scenario) => scenario.id === id)?.label ?? id;
}

export interface ScenarioSummary {
  id: ScenarioId;
  label: string;
  /** Fraction of grid cells with a value, per factor (regardless of whether the factor is active). */
  factorCoverage: Record<FactorId, number>;
  meanWeightedCoverage: number;
  candidateCount: number;
  unscoredCount: number;
  cells: RankedCell[];
}

export interface RankChange {
  cellId: string;
  name: string;
  completeRank: number | null;
  gapRank: number | null;
  completeScore: number | null;
  gapScore: number | null;
  gapCoverage: number;
  /** Positive = moved up in the data-gap scenario. null if not ranked in one of them. */
  delta: number | null;
}

export interface ScenarioComparison {
  complete: ScenarioSummary;
  incomplete: ScenarioSummary;
  changes: RankChange[];
  limitations: string[];
}

export function summarizeScenario(id: ScenarioId, weights: Record<FactorId, number>, active: FactorId[]): ScenarioSummary {
  const grid = createDemoCells(id === "incomplete");
  const cells = rankCells(grid, weights, active);
  const factorCoverage = Object.fromEntries(FACTORS.map((factor) => [
    factor.id,
    grid.filter((cell) => cell.factors[factor.id] !== null).length / grid.length,
  ])) as Record<FactorId, number>;
  return {
    id,
    label: SCENARIOS.find((scenario) => scenario.id === id)!.label,
    factorCoverage,
    meanWeightedCoverage: cells.reduce((sum, cell) => sum + cell.coverage, 0) / cells.length,
    candidateCount: cells.filter((cell) => cell.eligible).length,
    unscoredCount: cells.filter((cell) => cell.score === null).length,
    cells,
  };
}

export function compareScenarios(weights: Record<FactorId, number>, active: FactorId[]): ScenarioComparison {
  const complete = summarizeScenario("complete", weights, active);
  const incomplete = summarizeScenario("incomplete", weights, active);
  const changes = complete.cells.map((cell, index) => {
    const gap = incomplete.cells[index];
    return {
      cellId: cell.id,
      name: formatCellName(cell),
      completeRank: cell.rank,
      gapRank: gap.rank,
      completeScore: cell.score,
      gapScore: gap.score,
      gapCoverage: gap.coverage,
      delta: cell.rank !== null && gap.rank !== null ? cell.rank - gap.rank : null,
    };
  }).sort((a, b) => (a.completeRank ?? 999) - (b.completeRank ?? 999) || a.cellId.localeCompare(b.cellId));
  const limitations = [
    "Both scenarios are synthetic. Neither represents a surveyed area.",
    "In the data-gap scenario, cells with missing factors are scored only from the factors that have data. Their score can rise or fall because of the gap, not because the location is different.",
    "Cells under 50% weighted coverage drop out of the ranking. That says nothing about how suitable they are.",
    "Rank changes compare two synthetic inputs under the same weights. They are not a measure of model accuracy.",
  ];
  return { complete, incomplete, changes, limitations };
}
