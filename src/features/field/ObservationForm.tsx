import { useState } from "react";
import type { FormEvent } from "react";
import { Check, MapPin } from "lucide-react";
import { formatCellName } from "../../analysis";
import { localIsoDate, OBSERVATION_KINDS, parseDischargeInput, validateObservation } from "../../fieldData";
import type { FieldObservation, ObservationKind } from "../../fieldData";
import { Notice, fmtPct, fmtScore } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";

const blank = (gridCell: string) => ({
  kind: "Spring condition" as ObservationKind,
  date: localIsoDate(new Date()),
  gridCell,
  notes: "",
  dischargeLpm: "",
  consent: "Not collected" as FieldObservation["consent"],
});

export function ObservationForm({ ws, onSaved }: { ws: Workspace; onSaved: () => void }) {
  const [form, setForm] = useState(() => blank(ws.selectedCell.id));
  const [error, setError] = useState("");
  const [gps, setGps] = useState<FieldObservation["gps"]>();
  const [gpsMessage, setGpsMessage] = useState("");
  const snapshot = ws.cells.find((cell) => cell.id === form.gridCell);
  const today = localIsoDate(new Date());

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateObservation(form, today);
    if (problem) { setError(problem); return; } // keep all entered values in the form
    const record: FieldObservation = {
      id: crypto.randomUUID(),
      kind: form.kind,
      date: form.date,
      gridCell: form.gridCell,
      notes: form.notes.trim(),
      consent: form.consent,
      dischargeLpm: form.kind === "Discharge measurement" ? parseDischargeInput(form.dischargeLpm)! : undefined,
      analysisScore: snapshot?.score ?? null,
      dataCoverage: snapshot?.coverage ?? 0,
      scenario: ws.settings.scenario,
      gps,
      createdAt: new Date().toISOString(),
    };
    if (ws.addObservation(record)) {
      setForm(blank(form.gridCell));
      setGps(undefined);
      setGpsMessage("");
      setError("");
      onSaved();
    }
  }

  function attachGps() {
    setGpsMessage("");
    if (!navigator.geolocation) { setGpsMessage("Location is not available in this browser."); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => { setGps({ latitude: position.coords.latitude, longitude: position.coords.longitude }); setGpsMessage("GPS attached to this draft."); },
      (geoError) => setGpsMessage(`Could not attach GPS: ${geoError.message}`),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));
  return (
    <form className="obs-form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <label className="field">Observation type
          <select value={form.kind} onChange={(event) => set("kind", event.target.value as ObservationKind)}>
            {OBSERVATION_KINDS.map((kind) => <option key={kind}>{kind}</option>)}
          </select>
        </label>
        <label className="field">Date
          <input type="date" value={form.date} max={today} min="1950-01-01" onChange={(event) => set("date", event.target.value)} aria-invalid={error.includes("date")} />
        </label>
        <label className="field">Schematic grid cell
          <select value={form.gridCell} onChange={(event) => set("gridCell", event.target.value)}>
            {ws.grid.map((cell) => <option key={cell.id} value={cell.id}>{formatCellName(cell)}</option>)}
          </select>
        </label>
        {form.kind === "Discharge measurement" && (
          <label className="field">Discharge (L/min)
            <input inputMode="decimal" value={form.dischargeLpm} onChange={(event) => set("dischargeLpm", event.target.value)} placeholder="e.g. 8.5" aria-invalid={error.toLowerCase().includes("discharge")} aria-describedby="discharge-hint" />
            <span id="discharge-hint" className="hint">Plain number in litres per minute, &gt; 0 and ≤ 100,000.</span>
          </label>
        )}
      </div>
      <label className="field">Notes
        <textarea rows={3} maxLength={1000} value={form.notes} onChange={(event) => set("notes", event.target.value)} placeholder="Describe what you observed. Avoid names or identifying details." />
        <span className="hint">{form.notes.length}/1000</span>
      </label>
      <label className="field">Consent status (optional, not verified)
        <select value={form.consent} onChange={(event) => set("consent", event.target.value as FieldObservation["consent"])}>
          <option>Not collected</option><option>Community consent recorded</option>
        </select>
      </label>
      <div className="gps-row">
        <MapPin size={16} aria-hidden="true" />
        <span>{gps ? `${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}` : "No GPS attached (optional)"}</span>
        <button type="button" className="btn btn-ghost" onClick={attachGps}>{gps ? "Refresh GPS" : "Attach GPS"}</button>
        {gps && <button type="button" className="btn btn-ghost" onClick={() => { setGps(undefined); setGpsMessage(""); }}>Remove</button>}
      </div>
      <p className="hint">GPS is requested only when you press Attach. Coordinates are stored unencrypted in this browser's local storage and are included in any export you make.</p>
      {gpsMessage && <Notice tone={gps ? "success" : "error"} role="status">{gpsMessage}</Notice>}
      <div className="snapshot">Snapshot saved with this record: <strong>{snapshot ? formatCellName(snapshot) : "—"}</strong> · score {fmtScore(snapshot?.score)} · {fmtPct(snapshot?.coverage ?? 0)} coverage · {ws.settings.scenario} scenario</div>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <div className="form-actions">
        <button className="btn btn-primary" type="submit"><Check size={16} /> Save on this device</button>
      </div>
    </form>
  );
}
