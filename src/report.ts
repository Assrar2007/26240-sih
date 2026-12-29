import { CANDIDATE_MIN_COVERAGE, createDemoCells, FACTORS, formatCellName, MISSING_DATA_RULE, normalizeWeights, rankCells } from "./analysis";
import type { FactorId } from "./analysis";
import type { FieldObservation, ScenarioId } from "./fieldData";
import { scenarioLabel } from "./scenarios";

export const REPORT_FORMAT = "springwise.analysis-run";
export const REPORT_FORMAT_VERSION = 1;

export interface RunReportInput {
  scenario: ScenarioId;
  weights: Record<FactorId, number>;
  activeFactors: FactorId[];
  includedObservations: FieldObservation[];
  importedPointCount: number;
  generatedAt?: string;
}

const round = (value: number | null, digits = 2) => value === null ? null : Number(value.toFixed(digits));

export function buildRunReport(input: RunReportInput) {
  const grid = createDemoCells(input.scenario === "incomplete");
  const cells = rankCells(grid, input.weights, input.activeFactors);
  const normalized = normalizeWeights(input.weights, input.activeFactors);
  return {
    format: REPORT_FORMAT,
    formatVersion: REPORT_FORMAT_VERSION,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    dataStatus: "SYNTHETIC DEMONSTRATION. Not official, not field-verified, and not a hydrogeological model output.",
    scenario: { id: input.scenario, label: scenarioLabel(input.scenario) },
    method: {
      name: "Weighted multi-criteria overlay (transparent baseline, not machine learning)",
      scoreMeaning: "Relative prioritization indicator within this synthetic grid (0–100). It is not a calibrated recharge probability and does not mark a confirmed springshed boundary.",
      weightNormalization: "Active input weights are rescaled to sum to 1. If all active weights are 0, they are treated as equal.",
      missingDataBehavior: MISSING_DATA_RULE,
      candidateRule: `Scored cells with weighted coverage ≥ ${CANDIDATE_MIN_COVERAGE * 100}% are ranked by descending score; ties are broken by cell id.`,
      sensitivity: "Deterministic local weight perturbation: each active factor's input weight changed ±20% one at a time, then renormalized. The range shows how much the score moves under those changes. It is not a statistical confidence interval.",
    },
    factors: FACTORS.map((factor) => ({
      id: factor.id,
      label: factor.label,
      direction: factor.direction,
      active: input.activeFactors.includes(factor.id),
      inputWeight: input.weights[factor.id],
      normalizedWeight: round(normalized[factor.id], 4),
    })),
    cells: cells.map((cell) => ({
      id: cell.id,
      name: formatCellName(cell),
      score: round(cell.score),
      weightedCoverage: round(cell.coverage, 4),
      rank: cell.rank,
      sensitivityRange: { min: round(cell.sensitivity.min), max: round(cell.sensitivity.max) },
      factorValues: cell.factors,
    })),
    candidateRanking: cells.filter((cell) => cell.rank !== null).sort((a, b) => a.rank! - b.rank!).map((cell) => ({ rank: cell.rank, id: cell.id, name: formatCellName(cell), score: round(cell.score) })),
    provenance: {
      factorLayers: "Programmatically generated synthetic values. No external source, date, CRS, or resolution.",
      springPoints: "Synthetic schematic positions. Not geographic coordinates.",
      importedPoints: `${input.importedPointCount} user-imported WGS84 point(s) held in memory this session. They are NOT included in or analysed against this grid.`,
      publicDatasets: "None connected.",
    },
    caveats: [
      "All factor values are synthetic and illustrative.",
      "No hazard, landslide, tenure, ecological, or infrastructure constraints are assessed. A missing layer is not evidence that a site is safe.",
      "This report gives no construction specifications and makes no recharge guarantees.",
      "Qualified hydrogeologists, local knowledge, and field assessment are required before any intervention decision.",
    ],
    fieldObservations: {
      note: "Included only because the user selected them. User-entered, unverified. Not ground truth and not a validation of the analysis. May contain GPS coordinates.",
      records: input.includedObservations,
    },
  };
}

export type RunReport = ReturnType<typeof buildRunReport>;

export function downloadJson(fileName: string, content: string): void {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
