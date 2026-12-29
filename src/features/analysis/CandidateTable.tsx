import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { formatCellName } from "../../analysis";
import type { RankedCell } from "../../analysis";
import { fmtPct, fmtScore } from "../../components/ui";

type SortKey = "rank" | "name" | "score" | "coverage" | "spread";

export function sortCandidates(cells: RankedCell[], key: SortKey, ascending: boolean): RankedCell[] {
  const value = (cell: RankedCell): number | string => {
    switch (key) {
      case "name": return formatCellName(cell);
      case "score": return cell.score ?? -1;
      case "coverage": return cell.coverage;
      case "spread": return cell.sensitivity.min === null ? -1 : (cell.sensitivity.max! - cell.sensitivity.min);
      default: return cell.rank ?? 999;
    }
  };
  return [...cells].sort((a, b) => {
    const va = value(a); const vb = value(b);
    const cmp = typeof va === "string" ? va.localeCompare(vb as string) : va - (vb as number);
    return (ascending ? cmp : -cmp) || a.id.localeCompare(b.id);
  });
}

export function CandidateTable({ cells, selectedId, onSelect }: { cells: RankedCell[]; selectedId: string; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: "rank", asc: true });
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = cells.filter((cell) => (showAll || cell.eligible) && (!q || formatCellName(cell).toLowerCase().includes(q)));
    return sortCandidates(filtered, sort.key, sort.asc);
  }, [cells, query, showAll, sort]);
  const header = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.asc ? "ascending" : "descending") : "none"}>
      <button className="sort-btn" onClick={() => setSort((current) => ({ key, asc: current.key === key ? !current.asc : key === "rank" || key === "name" }))}>
        {label}<span aria-hidden="true">{sort.key === key ? (sort.asc ? " ▲" : " ▼") : ""}</span>
      </button>
    </th>
  );
  return (
    <div>
      <div className="table-tools">
        <label className="search-field"><Search size={15} aria-hidden="true" /><span className="sr-only">Search cells</span>
          <input type="search" placeholder="Search e.g. C3" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <label className="inline-check"><input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} /> Include unranked cells</label>
        <span className="fine" aria-live="polite">{rows.length} shown</span>
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <caption className="sr-only">Candidate areas. Select a row to show it on the map.</caption>
          <thead><tr>{header("rank", "Rank")}{header("name", "Cell")}{header("score", "Score")}{header("coverage", "Coverage")}{header("spread", "±20% range")}</tr></thead>
          <tbody>
            {rows.map((cell) => (
              <tr key={cell.id} className={selectedId === cell.id ? "selected" : ""}>
                <td>{cell.rank ?? "—"}</td>
                <td><button className="row-link" aria-pressed={selectedId === cell.id} onClick={() => onSelect(cell.id)}>{formatCellName(cell)}</button></td>
                <td>{fmtScore(cell.score)}</td>
                <td className={cell.coverage < 0.75 ? "warn-text" : ""}>{fmtPct(cell.coverage)}</td>
                <td>{cell.sensitivity.min === null ? "—" : `${fmtScore(cell.sensitivity.min)}–${fmtScore(cell.sensitivity.max)}`}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="empty-row">No cells match. Clear the search or include unranked cells.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
