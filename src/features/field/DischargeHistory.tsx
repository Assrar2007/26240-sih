import { useMemo, useState } from "react";
import { Droplets } from "lucide-react";
import { formatCellName } from "../../analysis";
import { buildDischargeSeries, GAP_THRESHOLD_DAYS } from "../../discharge";
import type { FieldObservation } from "../../fieldData";
import { EmptyState } from "../../components/ui";

const W = 620;
const H = 220;
const PAD = { l: 48, r: 16, t: 14, b: 34 };

export function DischargeHistory({ observations }: { observations: FieldObservation[] }) {
  const series = useMemo(() => buildDischargeSeries(observations), [observations]);
  const [cell, setCell] = useState<string | null>(null);
  const active = series.find((item) => item.gridCell === cell) ?? series[0];
  if (!active) {
    return <EmptyState icon={<Droplets size={20} />} title="No discharge measurements yet">Save two or more dated "Discharge measurement" records for the same grid cell to see a history.</EmptyState>;
  }
  const t0 = Date.parse(active.firstDate);
  const t1 = Math.max(Date.parse(active.lastDate), t0 + 86400000);
  const yMax = active.max * 1.15 || 1;
  const x = (date: string) => PAD.l + ((Date.parse(date) - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (value: number) => H - PAD.b - (value / yMax) * (H - PAD.t - PAD.b);
  const segments: string[] = [];
  active.points.forEach((point, index) => {
    const cmd = index === 0 || point.gapBefore ? "M" : "L"; // break the line across long gaps instead of implying continuity
    segments.push(`${cmd}${x(point.date).toFixed(1)},${y(point.dischargeLpm).toFixed(1)}`);
  });
  const name = (id: string) => { const [, r, c] = id.split("-").map(Number); return Number.isFinite(r) ? formatCellName({ row: r, column: c }) : id; };
  return (
    <div className="discharge">
      {series.length > 1 && (
        <label className="select-field inline"><span>Grid cell</span>
          <select value={active.gridCell} onChange={(event) => setCell(event.target.value)}>
            {series.map((item) => <option key={item.gridCell} value={item.gridCell}>{name(item.gridCell)} ({item.points.length})</option>)}
          </select>
        </label>
      )}
      {active.points.length < 2 && <p className="fine">Only one measurement for {name(active.gridCell)}. Add more dated readings to see change over time.</p>}
      <figure>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Discharge in litres per minute for ${name(active.gridCell)} from ${active.firstDate} to ${active.lastDate}. Data table follows.`}>
          {[0, 0.5, 1].map((f) => <g key={f}><line x1={PAD.l} x2={W - PAD.r} y1={y(yMax * f)} y2={y(yMax * f)} stroke="#e1e6dd" /><text x={PAD.l - 6} y={y(yMax * f) + 4} textAnchor="end" className="axis-label">{(yMax * f).toFixed(1)}</text></g>)}
          <text x={8} y={PAD.t + 4} className="axis-label">L/min</text>
          {active.points.filter((p) => p.gapBefore).map((p, i) => {
            const prev = active.points[active.points.indexOf(p) - 1];
            return <rect key={i} x={x(prev.date)} y={PAD.t} width={x(p.date) - x(prev.date)} height={H - PAD.t - PAD.b} fill="#f6ead2" opacity={0.7}><title>Gap of {p.daysSincePrevious} days with no measurement</title></rect>;
          })}
          <path d={segments.join(" ")} fill="none" stroke="#1f6f8b" strokeWidth={2.5} />
          {active.points.map((point) => <circle key={point.id} cx={x(point.date)} cy={y(point.dischargeLpm)} r={4.5} fill="#1f6f8b" stroke="#fff" strokeWidth={1.5}><title>{point.date}: {point.dischargeLpm} L/min</title></circle>)}
          <text x={PAD.l} y={H - 10} className="axis-label">{active.firstDate}</text>
          <text x={W - PAD.r} y={H - 10} textAnchor="end" className="axis-label">{active.lastDate}</text>
        </svg>
        <figcaption className="fine">Shaded bands and line breaks mark intervals longer than {GAP_THRESHOLD_DAYS} days with no measurement. User-entered values, not verified. A trend here does not demonstrate an intervention effect.</figcaption>
      </figure>
      <div className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">Discharge measurements</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Discharge (L/min)</th><th scope="col">Days since previous</th></tr></thead>
          <tbody>{active.points.map((point) => (
            <tr key={point.id}><td>{point.date}</td><td>{point.dischargeLpm}</td><td className={point.gapBefore ? "warn-text" : ""}>{point.daysSincePrevious ?? "—"}{point.gapBefore ? " (gap)" : ""}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
