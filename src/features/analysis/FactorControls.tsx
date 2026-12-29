import { RotateCcw } from "lucide-react";
import { FACTORS, MISSING_DATA_RULE } from "../../analysis";
import { Notice, factorColor, fmtPct } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";

export function FactorControls({ ws }: { ws: Workspace }) {
  const { settings, normalized, warnings } = ws;
  return (
    <div className="factor-controls">
      <div className="factor-head">
        <p className="fine">Input weights (0–60) are rescaled to sum to 100% across active factors.</p>
        <button className="btn btn-ghost" onClick={ws.resetWeights}><RotateCcw size={15} /> Reset weights</button>
      </div>
      {warnings.noActiveFactors && <Notice tone="error" role="alert">No factor is active, so no cell can be scored. Turn on at least one factor.</Notice>}
      {warnings.allZeroWeights && <Notice tone="warn" role="status">Every active weight is 0, so active factors are weighted equally.</Notice>}
      {warnings.lowCoverageCells > 0 && <Notice tone="warn">{warnings.lowCoverageCells} scored cell{warnings.lowCoverageCells === 1 ? " has" : "s have"} under 75% weighted coverage (dashed on the map).</Notice>}
      <ul className="factor-list">
        {FACTORS.map((factor) => {
          const active = settings.activeFactors.includes(factor.id);
          const id = `w-${factor.id}`;
          return (
            <li key={factor.id} className={`factor-item ${active ? "" : "inactive"}`}>
              <div className="factor-top">
                <label className="factor-check">
                  <input type="checkbox" checked={active} onChange={() => ws.toggleFactor(factor.id)} />
                  <span className="swatch" style={{ background: factorColor(factor.id) }} aria-hidden="true" />
                  <strong>{factor.label}</strong>
                </label>
                <output htmlFor={id} className="weight-out">{active ? fmtPct(normalized[factor.id]) : "Off"}</output>
              </div>
              <input id={id} type="range" min={0} max={60} step={1} value={settings.weights[factor.id]} disabled={!active}
                onChange={(event) => ws.setWeight(factor.id, Number(event.target.value))}
                aria-label={`${factor.label} input weight`} aria-valuetext={`input ${settings.weights[factor.id]}, normalized ${fmtPct(normalized[factor.id])}`}
                style={{ accentColor: factorColor(factor.id) }} />
              <div className="factor-meta">
                <span title="Direction">↑ {factor.direction}</span>
                <span>Input {settings.weights[factor.id]}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <details className="disclosure">
        <summary>How missing data is treated</summary>
        <p>{MISSING_DATA_RULE}</p>
      </details>
    </div>
  );
}
