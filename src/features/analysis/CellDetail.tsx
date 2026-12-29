import { FACTORS, factorContributions, formatCellName, LOW_COVERAGE_THRESHOLD } from "../../analysis";
import type { RankedCell } from "../../analysis";
import { Meter, Notice, factorColor, fmtPct, fmtScore } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";

export function CellDetail({ ws, cell }: { ws: Workspace; cell: RankedCell }) {
  const contributions = factorContributions(cell, ws.settings.weights, ws.settings.activeFactors);
  const sens = cell.sensitivity;
  const records = ws.observations.filter((record) => record.gridCell === cell.id);
  return (
    <div className="cell-detail" aria-live="polite">
      <div className="cell-score">
        <div className="score-big" style={{ borderColor: cell.score === null ? "#c9ccc4" : undefined }}>
          <span>{fmtScore(cell.score)}</span><small>/100</small>
        </div>
        <div>
          <h3>{formatCellName(cell)}</h3>
          <p className="fine">{cell.rank ? `Rank ${cell.rank} in the review queue` : cell.score === null ? "Not scored: no active factor has data here" : "Not ranked: coverage below 50%"}</p>
          <p className="fine">Relative prioritization score. Not a probability.</p>
        </div>
      </div>
      <dl className="kv">
        <div><dt>Weighted coverage</dt><dd>{fmtPct(cell.coverage)}<Meter value={cell.coverage} label="Weighted coverage" tone={cell.coverage < LOW_COVERAGE_THRESHOLD ? "amber" : "green"} /></dd></div>
        <div><dt>Weight-perturbation range</dt><dd>{sens.min === null ? "—" : `${fmtScore(sens.min)}–${fmtScore(sens.max)}`}<small className="fine block">Each active weight ±20%, one at a time. Deterministic, not a confidence interval.</small></dd></div>
      </dl>
      {cell.score !== null && cell.coverage < LOW_COVERAGE_THRESHOLD && <Notice tone="warn">This score uses only {fmtPct(cell.coverage)} of the active weight. Missing factors are left out, not scored as zero.</Notice>}

      <h4>Factor contributions</h4>
      {contributions.length === 0 ? <p className="fine">No active factors.</p> : (
        <table className="contrib-table">
          <caption className="sr-only">How each active factor contributes to the score</caption>
          <thead><tr><th scope="col">Factor</th><th scope="col">Value</th><th scope="col">Weight used</th><th scope="col">Points</th></tr></thead>
          <tbody>
            {contributions.map((item) => (
              <tr key={item.factor}>
                <th scope="row"><span className="swatch" style={{ background: factorColor(item.factor) }} aria-hidden="true" />{FACTORS.find((factor) => factor.id === item.factor)!.label}</th>
                <td>{item.value === null ? <span className="missing">No data</span> : Math.round(item.value)}</td>
                <td>{item.value === null ? <span className="fine">excluded ({fmtPct(item.normalizedWeight)})</span> : fmtPct(item.effectiveWeight)}</td>
                <td><span className="bar-cell"><i style={{ width: `${item.points}%`, background: factorColor(item.factor) }} />{item.points.toFixed(1)}</span></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={3}>Score (sum of points)</th><td>{fmtScore(cell.score)}</td></tr></tfoot>
        </table>
      )}
      <p className="fine">Points = factor value × weight used. "Weight used" spreads the active weight over the factors that have data in this cell.</p>
      <p className="fine">{records.length ? `${records.length} field record(s) on this device reference this cell.` : "No field records reference this cell."}</p>
      <Notice tone="info">Use this cell to plan field review only. It needs hydrogeologist and local assessment. Hazards are not assessed here.</Notice>
    </div>
  );
}
