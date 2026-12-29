import { useMemo, useState } from "react";
import { Crosshair, MapPinned } from "lucide-react";
import { approximateExtentKm, filterPoints, fitProjection, pointBounds, prepareExplorerPoints } from "../../points";
import type { ImportedPoint } from "../../upload";
import { EmptyState, Notice } from "../../components/ui";

const W = 640;
const H = 380;

/**
 * Geographic explorer for imported WGS84 points. Drawn as local SVG with an equirectangular display
 * transform. No basemap, no tiles, no network requests. Deliberately separate from the schematic grid.
 */
export function PointExplorer({ points }: { points: ImportedPoint[] }) {
  const all = useMemo(() => prepareExplorerPoints(points), [points]);
  const sources = useMemo(() => [...new Set(all.map((point) => point.sourceName))], [all]);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [fitToFiltered, setFitToFiltered] = useState(true);
  const visible = useMemo(() => filterPoints(all, query, source), [all, query, source]);
  const bounds = pointBounds(fitToFiltered && visible.length ? visible : all);
  const selectedPoint = all.find((point) => point.key === selected) ?? null;

  if (!all.length) {
    return <EmptyState icon={<MapPinned size={20} />} title="No imported points yet">Import a GeoJSON or CSV point file above. The points appear here at their real WGS84 coordinates, separate from the synthetic schematic.</EmptyState>;
  }
  const projection = fitProjection(bounds!, W, H);
  const extent = approximateExtentKm(bounds!);
  const duplicateTotal = all.filter((point) => point.duplicateCount > 0).length;
  const gridLines = niceTicks(bounds!.minLon, bounds!.maxLon).map((lon) => ({ lon })).concat();
  const latLines = niceTicks(bounds!.minLat, bounds!.maxLat);

  return (
    <div className="explorer">
      <Notice tone="info" title="Not analysed.">These points are shown in their own WGS84 coordinate space. They are <strong>not</strong> placed on, scored against, or compared with the synthetic 6 × 5 schematic, which has no geographic location.</Notice>
      <div className="table-tools">
        <label className="search-field"><span className="sr-only">Filter points</span><input type="search" placeholder="Filter by label or attribute" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="select-field inline"><span>Source</span>
          <select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="all">All files ({all.length})</option>
            {sources.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="inline-check"><input type="checkbox" checked={fitToFiltered} onChange={(event) => setFitToFiltered(event.target.checked)} /> Fit view to filtered points</label>
      </div>
      <div className="explorer-body">
        <figure className="explorer-plot">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Plot of ${visible.length} imported points. Use the table below for an accessible list.`}>
            <rect x="0" y="0" width={W} height={H} fill="#f6f8f4" />
            {gridLines.map(({ lon }) => { const [x] = projection.project(lon, bounds!.minLat); return <g key={`lon${lon}`}><line x1={x} x2={x} y1={0} y2={H} stroke="#dde3d8" /><text x={x + 3} y={H - 6} className="axis-label">{lon.toFixed(decimals(bounds!.maxLon - bounds!.minLon))}°</text></g>; })}
            {latLines.map((lat) => { const [, y] = projection.project(bounds!.minLon, lat); return <g key={`lat${lat}`}><line x1={0} x2={W} y1={y} y2={y} stroke="#dde3d8" /><text x={4} y={y - 3} className="axis-label">{lat.toFixed(decimals(bounds!.maxLat - bounds!.minLat))}°</text></g>; })}
            {visible.map((point) => {
              const [x, y] = projection.project(point.longitude, point.latitude);
              const isSelected = point.key === selected;
              return (
                <g key={point.key} onClick={() => setSelected(point.key)} className="plot-point">
                  <circle cx={x} cy={y} r={isSelected ? 8 : 5.5} fill={point.duplicateCount ? "#b26b12" : "#1f6f8b"} stroke={isSelected ? "#10291c" : "#fff"} strokeWidth={isSelected ? 3 : 1.5} />
                  {visible.length <= 40 && <text x={x + 8} y={y + 4} className="point-label">{point.label.slice(0, 24)}</text>}
                  <title>{point.label}</title>
                </g>
              );
            })}
          </svg>
          <figcaption className="fine">
            WGS84 lon/lat, equirectangular display (longitude scaled by cos latitude). Extent ≈ {extent.widthKm.toFixed(2)} × {extent.heightKm.toFixed(2)} km. No basemap is loaded.
            <span className="legend-key"><i className="key-spring" />Point</span><span className="legend-key"><i className="key-dup" />Shares coordinates with another point</span>
          </figcaption>
        </figure>
        <aside className="explorer-detail" aria-live="polite">
          {selectedPoint ? (
            <>
              <h3><Crosshair size={16} aria-hidden="true" /> {selectedPoint.label}</h3>
              <dl className="kv compact">
                <div><dt>Longitude</dt><dd>{selectedPoint.longitude.toFixed(6)}</dd></div>
                <div><dt>Latitude</dt><dd>{selectedPoint.latitude.toFixed(6)}</dd></div>
                <div><dt>Source file</dt><dd>{selectedPoint.sourceName}</dd></div>
                <div><dt>Feature id</dt><dd>{selectedPoint.id}</dd></div>
                <div><dt>Duplicates</dt><dd>{selectedPoint.duplicateCount ? `${selectedPoint.duplicateCount} other point(s) at these coordinates` : "None"}</dd></div>
              </dl>
              <h4>Imported attributes</h4>
              {Object.keys(selectedPoint.attributes).length ? (
                <dl className="kv compact">{Object.entries(selectedPoint.attributes).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
              ) : <p className="fine">No primitive attributes in this record.</p>}
              <p className="fine">Attributes are shown as plain text. They are not interpreted or validated.</p>
            </>
          ) : <p className="fine">Select a point on the plot or in the table to see coordinates and attributes.</p>}
          <p className="fine">{all.length} point(s) from {sources.length} file(s){duplicateTotal ? `, ${duplicateTotal} sharing coordinates` : ""}.</p>
        </aside>
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">Imported points (accessible list)</caption>
          <thead><tr><th scope="col">Label</th><th scope="col">Longitude</th><th scope="col">Latitude</th><th scope="col">Source</th><th scope="col">Duplicates</th></tr></thead>
          <tbody>
            {visible.slice(0, 300).map((point) => (
              <tr key={point.key} className={point.key === selected ? "selected" : ""}>
                <td><button className="row-link" aria-pressed={point.key === selected} onClick={() => setSelected(point.key)}>{point.label}</button></td>
                <td>{point.longitude.toFixed(6)}</td><td>{point.latitude.toFixed(6)}</td><td>{point.sourceName}</td>
                <td className={point.duplicateCount ? "warn-text" : ""}>{point.duplicateCount || "—"}</td>
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={5} className="empty-row">No points match the filter.</td></tr>}
          </tbody>
        </table>
        {visible.length > 300 && <p className="fine">Showing the first 300 of {visible.length} rows. Narrow the filter to see others.</p>}
      </div>
    </div>
  );
}

function decimals(span: number): number {
  if (span < 0.01) return 4;
  if (span < 0.1) return 3;
  if (span < 1) return 2;
  return 1;
}

function niceTicks(min: number, max: number): number[] {
  const span = Math.max(max - min, 0.002);
  const step = Math.pow(10, Math.floor(Math.log10(span / 3)));
  const steps = [step, step * 2, step * 5].find((candidate) => span / candidate <= 6) ?? step * 10;
  const ticks: number[] = [];
  const pad = span * 0.6;
  for (let value = Math.ceil((min - pad) / steps) * steps; value <= max + pad && ticks.length < 20; value += steps) ticks.push(Number(value.toFixed(6)));
  return ticks;
}
