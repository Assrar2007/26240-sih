import { useState } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Polygon, Polyline, Rectangle, Tooltip } from "react-leaflet";
import { formatCellName, LOW_COVERAGE_THRESHOLD } from "../../analysis";
import type { RankedCell } from "../../analysis";
import type { FieldObservation } from "../../fieldData";
import { fmtPct, fmtScore, scoreColor } from "../../components/ui";

export const SPRINGS = [
  { id: "sp-1", name: "Upper meadow seep", position: [442, 207] as [number, number], flow: "Seasonal · unmeasured" },
  { id: "sp-2", name: "East ridge spring", position: [332, 456] as [number, number], flow: "Perennial? · unverified" },
  { id: "sp-3", name: "Forest edge source", position: [158, 295] as [number, number], flow: "Seasonal · unmeasured" },
  { id: "sp-4", name: "Lower hollow spring", position: [223, 513] as [number, number], flow: "Dry-season status unknown" },
];

type LayerId = "suitability" | "springs" | "streams" | "field";
const LAYERS: Array<{ id: LayerId; label: string }> = [
  { id: "suitability", label: "Relative suitability" },
  { id: "springs", label: "Synthetic springs" },
  { id: "streams", label: "Drainage proxy" },
  { id: "field", label: "Field notes" },
];

/** Leaflet with CRS.Simple: a schematic, non-geographic canvas. No tiles or network requests. */
export function SchematicMap({ cells, selectedId, onSelect, observations, scenarioKey }: {
  cells: RankedCell[]; selectedId: string; onSelect: (id: string) => void; observations: FieldObservation[]; scenarioKey: string;
}) {
  const [layers, setLayers] = useState<LayerId[]>(["suitability", "springs", "streams", "field"]);
  const toggle = (id: LayerId) => setLayers((current) => current.includes(id) ? current.filter((layer) => layer !== id) : [...current, id]);
  const keyboardMove = (event: React.KeyboardEvent, cell: RankedCell) => {
    const delta: Record<string, [number, number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    const row = Math.max(0, Math.min(4, cell.row + move[0]));
    const column = Math.max(0, Math.min(5, cell.column + move[1]));
    onSelect(`cell-${row}-${column}`);
    requestAnimationFrame(() => document.getElementById(`grid-btn-cell-${row}-${column}`)?.focus());
  };
  // Keyboard grid mirrors the map: north (row 4) at top.
  const rows = [4, 3, 2, 1, 0];
  return (
    <div className="map-wrap">
      <fieldset className="layer-toggles">
        <legend className="sr-only">Map layers</legend>
        {LAYERS.map((layer) => (
          <label key={layer.id} className="chip-toggle">
            <input type="checkbox" checked={layers.includes(layer.id)} onChange={() => toggle(layer.id)} />
            <span>{layer.label}</span>
          </label>
        ))}
      </fieldset>
      <div className="map-area" aria-hidden="true">
        <MapContainer key={scenarioKey} crs={L.CRS.Simple} center={[260, 300]} zoom={-1} minZoom={-2} maxZoom={2}
          maxBounds={[[0, 0], [520, 620]]} maxBoundsViscosity={0.8} attributionControl={false} keyboard={false} className="leaflet-map">
          <Polygon positions={[[[30, 32], [70, 550], [155, 605], [440, 570], [490, 430], [458, 112], [330, 40], [30, 32]]]} pathOptions={{ color: "#5d8a66", weight: 2, dashArray: "7 7", fillColor: "#d8e8d2", fillOpacity: 0.12 }} />
          {layers.includes("streams") && <>
            <Polyline positions={[[476, 96], [430, 150], [388, 235], [330, 282], [276, 300], [211, 348], [150, 385], [80, 420]]} pathOptions={{ color: "#3f8fa0", weight: 3, opacity: 0.8 }} />
            <Polyline positions={[[416, 478], [371, 430], [330, 365], [276, 300]]} pathOptions={{ color: "#6aaab3", weight: 2, opacity: 0.8 }} />
            <Polyline positions={[[92, 154], [162, 201], [230, 245], [276, 300]]} pathOptions={{ color: "#6aaab3", weight: 2, opacity: 0.8 }} />
          </>}
          {layers.includes("suitability") && cells.map((cell) => {
            const selected = selectedId === cell.id;
            const lowCoverage = cell.score !== null && cell.coverage < LOW_COVERAGE_THRESHOLD;
            return (
              <Rectangle key={cell.id} bounds={[[cell.row * 100 + 18, cell.column * 100 + 18], [cell.row * 100 + 92, cell.column * 100 + 92]]}
                pathOptions={{ color: selected ? "#10291c" : lowCoverage ? "#a86d14" : "#ffffff", weight: selected ? 3.5 : 1.4, fillColor: scoreColor(cell.score), fillOpacity: cell.score === null ? 0.35 : 0.8, dashArray: lowCoverage || cell.score === null ? "4 4" : undefined }}
                eventHandlers={{ click: () => onSelect(cell.id) }}>
                <Tooltip sticky>
                  <strong>{formatCellName(cell)}</strong><br />
                  {cell.score === null ? "No score: no active factor has data" : `Relative score ${fmtScore(cell.score)}`}<br />
                  {fmtPct(cell.coverage)} weighted coverage
                </Tooltip>
              </Rectangle>
            );
          })}
          {layers.includes("springs") && SPRINGS.map((spring) => (
            <CircleMarker key={spring.id} center={spring.position} radius={7} pathOptions={{ color: "#fff", weight: 2, fillColor: "#1f6f8b", fillOpacity: 1 }}>
              <Tooltip>{spring.name} (synthetic)<br />{spring.flow}</Tooltip>
            </CircleMarker>
          ))}
          {layers.includes("field") && observations.map((observation, index) => {
            const [, row, column] = observation.gridCell.split("-").map(Number);
            if (!Number.isFinite(row) || !Number.isFinite(column)) return null;
            const offset = (index % 4) * 8;
            return (
              <CircleMarker key={observation.id} center={[row * 100 + 34 + offset, column * 100 + 76]} radius={5} pathOptions={{ color: "#fff", weight: 2, fillColor: "#7b4fa8", fillOpacity: 1 }}>
                <Tooltip>Field note · {observation.date}<br />{observation.kind}</Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
        <span className="map-badge">Schematic · no geographic scale or CRS</span>
      </div>
      <div className="map-legend">
        <span className="legend-ramp" aria-hidden="true" /><span>Lower → higher relative score</span>
        <span className="legend-key"><i className="key-gap" />Dashed: coverage &lt; 75% or no score</span>
        <span className="legend-key"><i className="key-spring" />Synthetic spring</span>
        <span className="legend-key"><i className="key-field" />Field note</span>
      </div>
      <div className="grid-keyboard" role="grid" aria-label="Schematic grid cells. Use arrow keys to move between cells.">
        {rows.map((row) => (
          <div role="row" key={row} className="grid-row">
            {cells.filter((cell) => cell.row === row).sort((a, b) => a.column - b.column).map((cell) => (
              <button key={cell.id} id={`grid-btn-${cell.id}`} role="gridcell" aria-selected={selectedId === cell.id}
                tabIndex={selectedId === cell.id ? 0 : -1} className={`grid-btn ${selectedId === cell.id ? "selected" : ""}`}
                style={{ background: scoreColor(cell.score) }} onClick={() => onSelect(cell.id)} onKeyDown={(event) => keyboardMove(event, cell)}
                aria-label={`${formatCellName(cell)}, ${cell.score === null ? "no score" : `score ${fmtScore(cell.score)}`}, ${fmtPct(cell.coverage)} coverage${cell.rank ? `, rank ${cell.rank}` : ""}`}>
                {formatCellName(cell).replace("Grid ", "")}<small>{fmtScore(cell.score)}</small>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
