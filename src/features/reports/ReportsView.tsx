import { useMemo, useState } from "react";
import { Download, FileJson } from "lucide-react";
import { FACTORS } from "../../analysis";
import { exportObservations } from "../../fieldData";
import { buildRunReport, downloadJson } from "../../report";
import { Notice, Panel, fmtPct } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";
import { scenarioLabel } from "../../scenarios";

export function ReportsView({ ws }: { ws: Workspace }) {
  const [included, setIncluded] = useState<string[]>([]);
  const includedRecords = ws.observations.filter((record) => included.includes(record.id));
  const report = useMemo(() => buildRunReport({
    scenario: ws.settings.scenario,
    weights: ws.settings.weights,
    activeFactors: ws.settings.activeFactors,
    includedObservations: includedRecords,
    importedPointCount: ws.importedPoints.length,
  }), [ws.settings, includedRecords, ws.importedPoints.length]);
  const toggle = (id: string) => setIncluded((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const stamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

  return (
    <div className="page">
      <div className="page-head">
        <p className="kicker">Data portability</p>
        <h1>Saved analysis & reports</h1>
        <p className="lede">Export a complete, self-describing record of the current analysis run. Exports are labelled synthetic and unverified. They are not official or field-verified products.</p>
      </div>

      <div className="two-col">
        <Panel title="Analysis run report" kicker="JSON">
          <dl className="kv compact">
            <div><dt>Scenario</dt><dd>{scenarioLabel(ws.settings.scenario)}</dd></div>
            <div><dt>Active factors</dt><dd>{ws.settings.activeFactors.length ? ws.settings.activeFactors.map((id) => `${FACTORS.find((f) => f.id === id)!.label} ${fmtPct(ws.normalized[id])}`).join(", ") : "None"}</dd></div>
            <div><dt>Cells / ranked</dt><dd>{report.cells.length} / {report.candidateRanking.length}</dd></div>
            <div><dt>Field records included</dt><dd>{includedRecords.length}</dd></div>
          </dl>
          <p className="fine">Includes the method, missing-data rule, per-cell score and weighted coverage, ±20% weight-perturbation ranges, candidate ranking, provenance status, and caveats.</p>
          {ws.warnings.noActiveFactors && <Notice tone="warn">No factors are active. The report will contain no scores.</Notice>}
          <button className="btn btn-primary" onClick={() => downloadJson(`springwise-run-${ws.settings.scenario}-${stamp()}.json`, JSON.stringify({ ...report, generatedAt: new Date().toISOString() }, null, 2))}><FileJson size={16} /> Download run report</button>
        </Panel>
        <Panel title="Field-observation export" kicker="JSON">
          <p className="fine">All {ws.observations.length} locally saved records, without analysis results. You can restore this file on the Field page. It may contain GPS coordinates.</p>
          <button className="btn btn-ghost" disabled={!ws.observations.length} onClick={() => downloadJson("springwise-field-observations.json", exportObservations(ws.observations))}><Download size={16} /> Download field records</button>
        </Panel>
      </div>

      <Panel title="Field records to include in the run report" kicker="Explicit opt-in">
        {ws.observations.length === 0 ? <p className="fine">No local field records. Run reports will contain none.</p> : (
          <>
            <div className="form-actions">
              <button className="btn btn-ghost" onClick={() => setIncluded(ws.observations.map((record) => record.id))}>Select all</button>
              <button className="btn btn-ghost" onClick={() => setIncluded([])}>Clear</button>
            </div>
            <ul className="check-list">
              {ws.observations.map((record) => (
                <li key={record.id}><label className="inline-check"><input type="checkbox" checked={included.includes(record.id)} onChange={() => toggle(record.id)} />
                  {record.date} · {record.kind} · {record.gridCell}{record.gps ? " · includes GPS" : ""}</label></li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Panel title="Report preview" kicker="First part of the JSON">
        <pre className="json-preview" tabIndex={0} aria-label="Report JSON preview">{JSON.stringify({ ...report, cells: `[${report.cells.length} cells]`, fieldObservations: { ...report.fieldObservations, records: `[${report.fieldObservations.records.length} records]` } }, null, 2)}</pre>
      </Panel>
    </div>
  );
}
