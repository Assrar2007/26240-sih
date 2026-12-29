import { useState } from "react";
import { Notice, Panel, SyntheticTag } from "../../components/ui";
import type { RouteId } from "../../hooks/useBrowser";
import type { Workspace } from "../../hooks/useWorkspace";
import { SCENARIOS } from "../../scenarios";
import type { ScenarioId } from "../../fieldData";
import { CandidateTable } from "./CandidateTable";
import { CellDetail } from "./CellDetail";
import { FactorControls } from "./FactorControls";
import { ScenarioCompare } from "./ScenarioCompare";
import { SchematicMap } from "./SchematicMap";

type Tab = "map" | "compare";

export function AnalysisView({ ws, navigate }: { ws: Workspace; navigate: (route: RouteId) => void }) {
  const [tab, setTab] = useState<Tab>("map");
  return (
    <div className="page">
      <div className="page-head row">
        <div>
          <p className="kicker">Weighted multi-criteria overlay · not machine learning</p>
          <h1>Suitability analysis</h1>
          <p className="lede">Rank synthetic schematic cells for field review. Change factors and weights, then see what moves.</p>
        </div>
        <label className="select-field">
          <span>Scenario</span>
          <select value={ws.settings.scenario} onChange={(event) => ws.setScenario(event.target.value as ScenarioId)}>
            {SCENARIOS.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.label}</option>)}
          </select>
        </label>
      </div>
      <Notice tone="synthetic">{SCENARIOS.find((s) => s.id === ws.settings.scenario)!.summary} All values are synthetic.</Notice>

      <div className="tabs" role="tablist" aria-label="Analysis views">
        <button role="tab" id="tab-map" aria-selected={tab === "map"} aria-controls="panel-map" onClick={() => setTab("map")}>Map & candidates</button>
        <button role="tab" id="tab-compare" aria-selected={tab === "compare"} aria-controls="panel-compare" onClick={() => setTab("compare")}>Compare scenarios</button>
      </div>

      {tab === "map" ? (
        <div id="panel-map" role="tabpanel" aria-labelledby="tab-map" className="analysis-grid">
          <Panel title="Factors & weights" kicker="Controls" className="area-controls"><FactorControls ws={ws} /></Panel>
          <Panel title={<>Upper ridge schematic <SyntheticTag /></>} kicker="Map" className="area-map">
            <SchematicMap cells={ws.cells} selectedId={ws.selectedCell.id} onSelect={ws.selectCell} observations={ws.observations} scenarioKey={ws.settings.scenario} />
          </Panel>
          <Panel title="Selected cell" kicker="Detail" className="area-detail" actions={<button className="btn btn-ghost" onClick={() => navigate("field")}>Add field note</button>}>
            <CellDetail ws={ws} cell={ws.selectedCell} />
          </Panel>
          <Panel title="Candidate areas" kicker="Field review queue" className="area-table">
            <CandidateTable cells={ws.cells} selectedId={ws.selectedCell.id} onSelect={ws.selectCell} />
            <Notice tone="warn">No hazard, land tenure, or construction constraints are assessed. A missing layer is not evidence that a site is safe.</Notice>
          </Panel>
        </div>
      ) : (
        <div id="panel-compare" role="tabpanel" aria-labelledby="tab-compare">
          <Panel title="Baseline vs data-gap scenario" kicker="Same weights, two synthetic inputs"><ScenarioCompare ws={ws} /></Panel>
        </div>
      )}
    </div>
  );
}
