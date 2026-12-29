import { ArrowRight, BarChart3, Database, FileText, MapPin } from "lucide-react";
import { formatCellName } from "../../analysis";
import { Notice, Panel, Stat, fmtPct, fmtScore } from "../../components/ui";
import type { RouteId } from "../../hooks/useBrowser";
import type { Workspace } from "../../hooks/useWorkspace";

export function OverviewView({ ws, navigate }: { ws: Workspace; navigate: (route: RouteId) => void }) {
  const ranked = ws.cells.filter((cell) => cell.rank !== null).sort((a, b) => a.rank! - b.rank!);
  const meanCoverage = ws.cells.reduce((sum, cell) => sum + cell.coverage, 0) / ws.cells.length;
  const steps = [
    { route: "analysis" as const, icon: <BarChart3 size={20} />, title: "1. Explore relative suitability", text: "Adjust factor weights, inspect cells, compare the complete and data-gap scenarios." },
    { route: "sources" as const, icon: <Database size={20} />, title: "2. Check data provenance", text: "See what each layer is (all synthetic here) and explore your own WGS84 points separately." },
    { route: "field" as const, icon: <MapPin size={20} />, title: "3. Record field observations", text: "Save dated notes and discharge readings on this device and review them over time." },
    { route: "reports" as const, icon: <FileText size={20} />, title: "4. Export a run report", text: "Download a JSON record of the method, weights, scores, sensitivity, and caveats." },
  ];
  return (
    <div className="page">
      <div className="page-head">
        <p className="kicker">SIH 2025 · Problem 26240</p>
        <h1>Springshed planning workspace</h1>
        <p className="lede">A transparent weighted-overlay prototype for deciding <em>where to look first</em> during spring revival field work. It ranks cells of a synthetic 6 × 5 schematic. It does not predict recharge.</p>
      </div>

      <Notice tone="synthetic" title="Everything on the schematic is synthetic.">Factor values, spring points, and drainage lines are generated for demonstration. There is no real project area, map scale, or public dataset behind them.</Notice>
      {ws.settingsMessage && <Notice tone="warn" role="status">{ws.settingsMessage} <button className="link-btn" onClick={ws.dismissSettingsMessage}>Dismiss</button></Notice>}

      <div className="stat-grid">
        <Stat label="Active scenario" value={ws.settings.scenario === "complete" ? "Baseline" : "Data gaps"} detail="Synthetic schematic" />
        <Stat label="Ranked candidate cells" value={ranked.length} detail="Scored, coverage ≥ 50%" tone="green" />
        <Stat label="Mean weighted coverage" value={fmtPct(meanCoverage)} detail={ws.warnings.lowCoverageCells ? `${ws.warnings.lowCoverageCells} cells below 75%` : "No low-coverage cells"} tone={ws.warnings.lowCoverageCells ? "amber" : "green"} />
        <Stat label="Field records on device" value={ws.observations.length} detail="User-entered, unverified" tone="violet" />
      </div>

      <div className="two-col">
        <Panel title="Planning journey" kicker="How to use this workspace">
          <ol className="journey">
            {steps.map((step) => (
              <li key={step.route}>
                <button className="journey-item" onClick={() => navigate(step.route)}>
                  <span className="journey-icon" aria-hidden="true">{step.icon}</span>
                  <span><strong>{step.title}</strong><small>{step.text}</small></span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Top of the review queue" kicker="Current weights" actions={<button className="btn btn-ghost" onClick={() => navigate("analysis")}>Open analysis <ArrowRight size={15} /></button>}>
          {ranked.length ? (
            <ol className="mini-rank">
              {ranked.slice(0, 5).map((cell) => (
                <li key={cell.id}>
                  <button onClick={() => { ws.selectCell(cell.id); navigate("analysis"); }}>
                    <span className="rank-badge">{cell.rank}</span>
                    <span className="mini-name">{formatCellName(cell)}</span>
                    <span className="mini-meta">{fmtPct(cell.coverage)} coverage</span>
                    <strong>{fmtScore(cell.score)}</strong>
                  </button>
                </li>
              ))}
            </ol>
          ) : <Notice tone="warn">No cell can be ranked with the current factor selection. Turn on at least one factor in the analysis.</Notice>}
          <p className="fine">Scores are relative within this synthetic grid (0–100). They are not probabilities. Every candidate still needs field verification.</p>
        </Panel>
      </div>

      <Panel title="Scientific boundary" kicker="What this prototype does not do">
        <ul className="boundary-list">
          <li>No hydrogeological model, DEM processing, or recharge estimation. Factor values are illustrative proxies.</li>
          <li>No hazard, landslide, tenure, or ecological layers. <strong>A missing hazard layer is not evidence that a site is safe.</strong></li>
          <li>No construction specifications, dimensions, or recharge guarantees.</li>
          <li>Field records are user-entered and unverified. They are not ground truth and do not validate the scores.</li>
        </ul>
      </Panel>
    </div>
  );
}
