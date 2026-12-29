import { useState } from "react";
import type { ChangeEvent } from "react";
import { Download, MapPin, Plus, Trash2, Upload } from "lucide-react";
import { formatCellName } from "../../analysis";
import { compareSnapshot } from "../../discharge";
import { exportObservations, previewObservationImport } from "../../fieldData";
import type { ObservationImportPreview } from "../../fieldData";
import { downloadJson } from "../../report";
import { EmptyState, Notice, Panel, fmtPct, fmtScore } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";
import { DischargeHistory } from "./DischargeHistory";
import { ObservationForm } from "./ObservationForm";

const cellName = (id: string) => { const [, r, c] = id.split("-").map(Number); return Number.isFinite(r) ? formatCellName({ row: r, column: c }) : id; };

export function FieldView({ ws }: { ws: Workspace }) {
  const [showForm, setShowForm] = useState(false);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<ObservationImportPreview | null>(null);
  const [restoreError, setRestoreError] = useState("");
  const load = ws.loadState;
  const blocked = load.status === "corrupt" || load.status === "unsupported";

  async function chooseRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setRestoreError("");
    setPreview(null);
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error("File exceeds 2 MB.");
      setPreview(previewObservationImport(await file.text(), ws.observations));
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : "Could not read file.");
    }
  }

  function remove(id: string) {
    if (window.confirm("Delete this field record from this device? This cannot be undone unless you have an export.")) ws.deleteObservation(id);
  }

  return (
    <div className="page">
      <div className="page-head row">
        <div>
          <p className="kicker">Field records · stored on this device</p>
          <h1>Field observations</h1>
          <p className="lede">Dated notes and discharge readings, each saved with the analysis snapshot at entry time so you can compare later. These records are not ground truth, and comparing them with scores is not a validation study.</p>
        </div>
        <div className="head-actions">
          <button className="btn btn-ghost" disabled={!ws.observations.length} onClick={() => downloadJson("springwise-field-observations.json", exportObservations(ws.observations))}><Download size={16} /> Export records</button>
          <button className="btn btn-primary" onClick={() => { setShowForm((value) => !value); setSaved(false); }} aria-expanded={showForm} disabled={blocked}><Plus size={16} /> {showForm ? "Close form" : "Add observation"}</button>
        </div>
      </div>

      {load.status === "migrated" && <Notice tone="success" role="status">{load.message}</Notice>}
      {blocked && (
        <Notice tone="error" role="alert" title="Saved records could not be loaded.">
          {load.message} Nothing has been deleted. Download the raw data to keep a copy, then reset local records to continue.
          <span className="notice-actions">
            <button className="btn btn-ghost" onClick={() => downloadJson("springwise-unreadable-backup.json", load.raw ?? "")}>Download raw backup</button>
            <button className="btn btn-danger" onClick={() => { if (window.confirm("Remove the unreadable saved records from this device?")) ws.clearAllObservations(); }}>Reset local records</button>
          </span>
        </Notice>
      )}
      {ws.storageError && <Notice tone="error" role="alert">{ws.storageError}</Notice>}
      {saved && <Notice tone="success" role="status">Observation saved on this device.</Notice>}
      <Notice tone="info">Records stay in this browser's local storage. They are unencrypted, not synced, and not backed up. Don't enter names or identifying community details.</Notice>

      {showForm && <Panel title="New observation" kicker="Local record"><ObservationForm ws={ws} onSaved={() => { setShowForm(false); setSaved(true); }} /></Panel>}

      <Panel title="Discharge history" kicker="Over time"><DischargeHistory observations={ws.observations} /></Panel>
      <div>
        <Panel title="Restore from export" kicker="Import saved records">
          <p className="fine">Restore records from a Springwise field-observation export. Records are checked against the schema. Records whose ID already exists are skipped, never overwritten. You see a preview before anything is saved.</p>
          <label className="btn btn-ghost file-btn"><Upload size={16} /> Choose export file<input type="file" accept=".json,application/json" onChange={chooseRestore} disabled={blocked} /></label>
          {restoreError && <Notice tone="error" role="alert">{restoreError}</Notice>}
          {preview && (
            <div className="restore-preview">
              <p><strong>{preview.incoming.length}</strong> new · <strong>{preview.duplicates.length}</strong> duplicate (skipped) · <strong>{preview.invalidCount}</strong> invalid (skipped)</p>
              {preview.incoming.length > 0 && <ul className="fine">{preview.incoming.slice(0, 5).map((record) => <li key={record.id}>{record.date} · {record.kind} · {cellName(record.gridCell)}</li>)}{preview.incoming.length > 5 && <li>…and {preview.incoming.length - 5} more</li>}</ul>}
              <div className="form-actions">
                <button className="btn btn-primary" disabled={!preview.incoming.length} onClick={() => { if (ws.addObservations(preview.incoming)) setPreview(null); }}>Add {preview.incoming.length} record(s)</button>
                <button className="btn btn-ghost" onClick={() => setPreview(null)}>Cancel</button>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <Panel title={`Saved records (${ws.observations.length})`} kicker="Snapshot vs current analysis">
        {ws.observations.length === 0 ? (
          <EmptyState icon={<MapPin size={20} />} title="No field records yet" action={!blocked && <button className="btn btn-primary" onClick={() => setShowForm(true)}><Plus size={16} /> Add observation</button>}>
            Add an observation to compare site notes or discharge readings with the analysis snapshot.
          </EmptyState>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <caption className="sr-only">Field records with saved and current scores</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Cell</th><th scope="col">Notes</th><th scope="col">Discharge</th><th scope="col">Saved score / cov.</th><th scope="col">Current score / cov.</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {[...ws.observations].sort((a, b) => b.date.localeCompare(a.date)).map((record) => {
                  const cmp = compareSnapshot(record, ws.cells.find((cell) => cell.id === record.gridCell), ws.settings.scenario);
                  return (
                    <tr key={record.id}>
                      <td>{record.date}</td>
                      <td>{record.kind}{record.gps && <span className="tag" title="GPS coordinates stored with this record">GPS</span>}</td>
                      <td>{cellName(record.gridCell)}</td>
                      <td className="notes-cell">{record.notes}</td>
                      <td>{record.dischargeLpm !== undefined ? `${record.dischargeLpm} L/min` : "—"}</td>
                      <td>{fmtScore(cmp.savedScore)} / {fmtPct(cmp.savedCoverage)}<small className="fine block">{record.scenario ?? "scenario not recorded"}</small></td>
                      <td>{fmtScore(cmp.currentScore)} / {fmtPct(cmp.currentCoverage)}
                        <small className="fine block">{cmp.scoreDelta === null ? "" : cmp.scoreDelta === 0 ? "unchanged" : `${cmp.scoreDelta > 0 ? "+" : ""}${cmp.scoreDelta.toFixed(1)} since saved`}{cmp.sameScenario === false ? " · different scenario" : ""}</small></td>
                      <td><button className="icon-btn" aria-label={`Delete record from ${record.date}`} onClick={() => remove(record.id)}><Trash2 size={15} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="fine">A score change since saving reflects changes to weights, factors, or scenario. It does not reflect anything observed in the field.</p>
        {ws.observations.length > 0 && <button className="btn btn-danger" onClick={() => { if (window.confirm(`Delete all ${ws.observations.length} field records from this device? Export first if you need them.`)) ws.clearAllObservations(); }}><Trash2 size={15} /> Delete all local records</button>}
      </Panel>
    </div>
  );
}
