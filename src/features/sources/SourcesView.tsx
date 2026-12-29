import { useState } from "react";
import type { ChangeEvent } from "react";
import { FileUp, Trash2 } from "lucide-react";
import { FACTORS } from "../../analysis";
import { Notice, Panel, factorColor } from "../../components/ui";
import type { Workspace } from "../../hooks/useWorkspace";
import { MAX_UPLOAD_BYTES, parseSpatialFile } from "../../upload";
import { PointExplorer } from "./PointExplorer";

export function SourcesView({ ws }: { ws: Workspace }) {
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const gaps = ws.settings.scenario === "incomplete";
  const sources = [...new Set(ws.importedPoints.map((point) => point.sourceName))];

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 2 MB upload limit.");
      if (sources.includes(file.name)) throw new Error(`A file named ${file.name} is already imported. Remove it first to re-import.`);
      const result = parseSpatialFile(file.name, await file.text(), file.size);
      ws.addImportedPoints(result.points);
      setMessage({ tone: "success", text: `${result.points.length} point(s) validated from ${file.name}. ${result.warning}` });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not read this spatial file." });
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <p className="kicker">Provenance & data quality</p>
        <h1>Data sources</h1>
        <p className="lede">What the demo knows, and what it doesn't. No public dataset is connected.</p>
      </div>

      <Panel title="Analysis input layers" kicker="All synthetic">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th scope="col">Layer</th><th scope="col">Source & date</th><th scope="col">Scale / CRS</th><th scope="col">Coverage in active scenario</th><th scope="col">Direction</th></tr></thead>
            <tbody>
              {FACTORS.map((factor) => {
                const partial = gaps && (factor.id === "rainfall" || factor.id === "geology");
                return (
                  <tr key={factor.id}>
                    <th scope="row"><span className="swatch" style={{ background: factorColor(factor.id) }} aria-hidden="true" />{factor.label}</th>
                    <td><span className="tag tag-synthetic">Synthetic</span> No external source or date</td>
                    <td>Illustrative 6 × 5 grid, no CRS</td>
                    <td className={partial ? "warn-text" : ""}>{partial ? "Partial: missing cells excluded" : "Complete within the demo grid"}</td>
                    <td>{factor.direction}</td>
                  </tr>
                );
              })}
              <tr><th scope="row">Spring points</th><td><span className="tag tag-synthetic">Synthetic</span> No discharge series</td><td>Schematic positions, not coordinates</td><td className="warn-text">Unverified sample points</td><td>Context only</td></tr>
              <tr><th scope="row">Hazard / landslide / tenure</th><td>Not supplied</td><td>—</td><td className="warn-text">Absent. This is not evidence of safety.</td><td>Not assessed</td></tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Import point observations" kicker="GeoJSON / CSV · WGS84 only" id="import">
        <div className="upload-row">
          <div>
            <p>GeoJSON <code>FeatureCollection</code> of Point features, or CSV with <code>longitude</code>, <code>latitude</code>, <code>crs</code> (= <code>EPSG:4326</code>) and an optional <code>name</code>/<code>label</code> column. Max 2 MB / 5,000 points. Files are read in the browser and held in memory for this session only. Nothing is uploaded.</p>
          </div>
          <label className="btn btn-primary file-btn"><FileUp size={16} /> Choose file
            <input type="file" accept=".geojson,.json,.csv,application/geo+json,text/csv" onChange={importFile} />
          </label>
        </div>
        {message && <Notice tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>{message.text}</Notice>}
        {sources.length > 0 && (
          <ul className="source-chips">
            {sources.map((name) => (
              <li key={name}><span>{name} · {ws.importedPoints.filter((point) => point.sourceName === name).length} pts</span>
                <button className="icon-btn" aria-label={`Remove ${name}`} onClick={() => ws.removeImportedSource(name)}><Trash2 size={14} /></button></li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Imported point explorer" kicker="Real coordinate space · not scored">
        <PointExplorer points={ws.importedPoints} />
      </Panel>
    </div>
  );
}
