import { useMemo } from "react";
import { FACTORS } from "../../analysis";
import { Meter, fmtPct, fmtScore } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";
import { compareScenarios } from "../../scenarios";

export function ScenarioCompare({ ws }: { ws: Workspace }) {
  const comparison = useMemo(() => compareScenarios(ws.settings.weights, ws.settings.activeFactors), [ws.settings.weights, ws.settings.activeFactors]);
  const changed = comparison.changes.filter((change) => change.delta !== 0 || change.completeScore !== change.gapScore);
  return (
    <div className="compare">
      <div className="compare-cols">
        {[comparison.complete, comparison.incomplete].map((summary) => (
          <div key={summary.id} className={`compare-card ${ws.settings.scenario === summary.id ? "current" : ""}`}>
            <h3>{summary.label}{ws.settings.scenario === summary.id && <span className="tag">Active</span>}</h3>
            <dl className="kv compact">
              <div><dt>Ranked candidates</dt><dd>{summary.candidateCount}</dd></div>
              <div><dt>Unscored cells</dt><dd>{summary.unscoredCount}</dd></div>
              <div><dt>Mean weighted coverage</dt><dd>{fmtPct(summary.meanWeightedCoverage)}</dd></div>
            </dl>
            <p className="fine">Cells with a value, per factor</p>
            <ul className="cov-list">
              {FACTORS.map((factor) => (
                <li key={factor.id}><span>{factor.label}{!ws.settings.activeFactors.includes(factor.id) && " (off)"}</span><Meter value={summary.factorCoverage[factor.id]} label={`${factor.label} cell coverage`} tone={summary.factorCoverage[factor.id] < 1 ? "amber" : "green"} /><span>{fmtPct(summary.factorCoverage[factor.id])}</span></li>
              ))}
            </ul>
            {ws.settings.scenario !== summary.id && <button className="btn btn-ghost" onClick={() => ws.setScenario(summary.id)}>Make active</button>}
          </div>
        ))}
      </div>
      <h3 className="sub-h">Ranking and score changes ({changed.length} of {comparison.changes.length} cells differ)</h3>
      <div className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">Rank and score per cell in each scenario, same weights</caption>
          <thead><tr><th scope="col">Cell</th><th scope="col">Baseline rank</th><th scope="col">Data-gap rank</th><th scope="col">Change</th><th scope="col">Score (base → gap)</th><th scope="col">Gap coverage</th></tr></thead>
          <tbody>
            {comparison.changes.map((change) => (
              <tr key={change.cellId} className={change.gapCoverage < 1 ? "highlight" : ""}>
                <th scope="row">{change.name}</th>
                <td>{change.completeRank ?? "—"}</td>
                <td>{change.gapRank ?? "unranked"}</td>
                <td>{change.delta === null ? (change.completeRank !== change.gapRank ? "dropped/added" : "—") : change.delta === 0 ? "same" : change.delta > 0 ? `▲ ${change.delta}` : `▼ ${-change.delta}`}</td>
                <td>{fmtScore(change.completeScore)} → {fmtScore(change.gapScore)}</td>
                <td className={change.gapCoverage < 0.75 ? "warn-text" : ""}>{fmtPct(change.gapCoverage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="sub-h">Limitations of this comparison</h3>
      <ul className="boundary-list">{comparison.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}
