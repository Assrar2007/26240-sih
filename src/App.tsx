import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent, CSSProperties, FormEvent, ReactNode } from "react";
import L from "leaflet";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Check, ChevronDown, ChevronRight,
  CircleHelp, Compass, Download, Droplet, Eye, EyeOff, FileUp, Layers, MapPin, Plus,
  RotateCcw, Search, ShieldCheck, SlidersHorizontal, Sparkles, Waves, X,
} from "lucide-react";
import { CircleMarker, MapContainer, Polygon, Polyline, Rectangle, Tooltip, useMapEvents } from "react-leaflet";
import {
  analyzeCells, createDemoCells, DEFAULT_WEIGHTS, FACTORS, formatCellName,
  normalizeWeights, sensitivityRange,
} from "./analysis";
import type { FactorId } from "./analysis";
import { exportObservations, parseObservations, STORAGE_KEY, validateObservation } from "./fieldData";
import type { FieldObservation, ObservationKind } from "./fieldData";
import { MAX_UPLOAD_BYTES, parseSpatialFile } from "./upload";
import type { ImportedPoint } from "./upload";

type LayerId = "suitability" | "coverage" | "springs" | "streams" | "field";

const SPRINGS = [
  { id: "sp-1", name: "Upper meadow seep", position: [442, 207] as [number, number], flow: "Seasonal · unmeasured" },
  { id: "sp-2", name: "East ridge spring", position: [332, 456] as [number, number], flow: "Perennial? · unverified" },
  { id: "sp-3", name: "Forest edge source", position: [158, 295] as [number, number], flow: "Seasonal · unmeasured" },
  { id: "sp-4", name: "Lower hollow spring", position: [223, 513] as [number, number], flow: "Dry-season status unknown" },
];

const LAYERS: Array<{ id: LayerId; label: string; color: string; description: string }> = [
  { id: "suitability", label: "Relative suitability", color: "#4e926a", description: "Weighted planning score" },
  { id: "coverage", label: "Data coverage", color: "#e0a33e", description: "Where factor inputs are available" },
  { id: "springs", label: "Spring observations", color: "#3286a0", description: "Synthetic, unverified locations" },
  { id: "streams", label: "Drainage proxy", color: "#8fc7c8", description: "Illustrative lines, not mapped streams" },
  { id: "field", label: "Field notes", color: "#9c6cc2", description: "Saved on this device only" },
];

const INITIAL_FORM = {
  kind: "Spring condition" as ObservationKind,
  date: new Date().toISOString().slice(0, 10),
  gridCell: "cell-2-2",
  notes: "",
  dischargeLpm: "",
  consent: "Not collected" as FieldObservation["consent"],
};

function App() {
  const [scenario, setScenario] = useState<"complete" | "incomplete">("complete");
  const [activeFactors, setActiveFactors] = useState<FactorId[]>(FACTORS.map((factor) => factor.id));
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [visibleLayers, setVisibleLayers] = useState<LayerId[]>(["suitability", "coverage", "springs", "streams", "field"]);
  const [selectedId, setSelectedId] = useState("cell-2-2");
  const [selectedSpring, setSelectedSpring] = useState<string | null>(null);
  const [observations, setObservations] = useState<FieldObservation[]>([]);
  const [storageError, setStorageError] = useState("");
  const [importedPoints, setImportedPoints] = useState<ImportedPoint[]>([]);
  const [importMessage, setImportMessage] = useState("");
  const [importError, setImportError] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [gps, setGps] = useState<FieldObservation["gps"]>();
  const [gpsMessage, setGpsMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const grid = useMemo(() => createDemoCells(scenario === "incomplete"), [scenario]);
  const analysis = useMemo(() => analyzeCells(grid, weights, activeFactors), [grid, weights, activeFactors]);
  const sortedCandidates = useMemo(
    () => analysis.filter((cell) => cell.score !== null && cell.coverage >= 0.5)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
    [analysis],
  );
  const selectedCell = analysis.find((cell) => cell.id === selectedId) ?? analysis[0];
  const selectedSpringItem = SPRINGS.find((spring) => spring.id === selectedSpring);
  const sensitivity = sensitivityRange(selectedCell, weights, activeFactors);
  const normalizedWeights = normalizeWeights(weights, activeFactors);
  const coverageAverage = Math.round(analysis.reduce((sum, cell) => sum + cell.coverage, 0) / analysis.length * 100);
  const highPriorityCount = sortedCandidates.filter((cell) => (cell.score ?? 0) >= 70).length;
  const searchResults = searchTerm.trim()
    ? [...SPRINGS.map((spring) => ({ id: spring.id, label: spring.name, kind: "spring" as const })),
      ...sortedCandidates.map((cell) => ({ id: cell.id, label: formatCellName(cell), kind: "cell" as const }))]
      .filter((item) => item.label.toLowerCase().includes(searchTerm.toLowerCase())).slice(0, 5)
    : [];

  useEffect(() => {
    try {
      setObservations(parseObservations(localStorage.getItem(STORAGE_KEY)));
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "Could not read saved local field records.");
    }
  }, []);

  function toggleFactor(id: FactorId) {
    setActiveFactors((current) => current.includes(id)
      ? current.filter((factor) => factor !== id)
      : [...current, id]);
  }

  function toggleLayer(id: LayerId) {
    setVisibleLayers((current) => current.includes(id)
      ? current.filter((layer) => layer !== id)
      : [...current, id]);
  }

  function selectGridCell(id: string) {
    setSelectedId(id);
    setSelectedSpring(null);
    setForm((current) => ({ ...current, gridCell: id }));
  }

  function selectSearchResult(id: string, kind: "spring" | "cell") {
    if (kind === "spring") {
      setSelectedSpring(id);
    } else {
      selectGridCell(id);
    }
    setSearchTerm("");
  }

  function saveObservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    const validationError = validateObservation(form);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    const currentCell = analysis.find((cell) => cell.id === form.gridCell);
    const observation: FieldObservation = {
      ...form,
      id: crypto.randomUUID(),
      notes: form.notes.trim(),
      dischargeLpm: form.kind === "Discharge measurement" ? Number(form.dischargeLpm) : undefined,
      analysisScore: currentCell?.score ?? null,
      dataCoverage: currentCell?.coverage ?? 0,
      gps,
      createdAt: new Date().toISOString(),
    };
    const next = [observation, ...observations];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setObservations(next);
      setForm({ ...INITIAL_FORM, gridCell: form.gridCell });
      setGps(undefined);
      setGpsMessage("");
      setShowForm(false);
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "Could not save this observation on this device.");
    }
  }

  function attachGps() {
    setGpsMessage("");
    if (!navigator.geolocation) {
      setGpsMessage("Location is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGps({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setGpsMessage("GPS attached. Coordinates remain in this browser's local storage.");
      },
      (error) => setGpsMessage(`Could not attach GPS: ${error.message}`),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportError("");
    setImportMessage("");
    try {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 2 MB upload limit.");
      const result = parseSpatialFile(file.name, await file.text(), file.size);
      const points = [...importedPoints, ...result.points];
      setImportedPoints(points);
      setImportMessage(`${result.points.length} point${result.points.length === 1 ? "" : "s"} validated from ${file.name}. ${result.warning}`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not read this spatial file.");
    }
  }

  function downloadExport() {
    const blob = new Blob([exportObservations(observations)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "springwise-field-observations.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  function resetDemo() {
    if (!window.confirm("Reset demo scenario, weights, imported points, and locally saved field records on this device?")) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      setObservations([]);
      setStorageError("");
      setImportedPoints([]);
      setImportError("");
      setImportMessage("");
      setScenario("complete");
      setWeights(DEFAULT_WEIGHTS);
      setActiveFactors(FACTORS.map((factor) => factor.id));
      setVisibleLayers(["suitability", "coverage", "springs", "streams", "field"]);
      setSelectedId("cell-2-2");
      setSelectedSpring(null);
      setForm(INITIAL_FORM);
      setGps(undefined);
      setFormError("");
      setShowForm(false);
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "Could not clear local field records.");
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Springwise home">
          <span className="brand-mark"><Droplet size={21} fill="currentColor" /></span>
          <span>springwise<span className="brand-period">.</span><small>FIELD PLANNING</small></span>
        </a>
        <div className="nav-label">WORKSPACE</div>
        <button className="nav-item active"><Compass size={17} /> Planning overview</button>
        <button className="nav-item" onClick={() => setShowForm(true)}><MapPin size={17} /> Field observations <span className="nav-count">{observations.length}</span></button>
        <button className="nav-item" onClick={() => document.getElementById("data-sources")?.scrollIntoView({ behavior: "smooth" })}><Layers size={17} /> Data sources</button>
        <div className="sidebar-bottom">
          <div className="guide-card">
            <div className="guide-icon"><CircleHelp size={16} /></div>
            <div><strong>Planning, not prescription</strong><p>Use these scores to guide field review, never as a construction plan.</p></div>
          </div>
          <div className="sidebar-user">
            <div className="avatar">SI</div><div><strong>SIH demo</strong><small>Local workspace</small></div>
            <button className="icon-button reset-small" title="Reset demo" onClick={resetDemo}><RotateCcw size={15} /></button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">Projects <ChevronRight size={14} /> <span>Spring revival planning</span></div>
          <div className="topbar-actions"><span className="local-badge"><span /> Local demo</span><span className="top-avatar">SI</span></div>
        </header>

        <div className="page-content">
          <div className="title-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" /> SIH 2025 <span className="eyebrow-separator">/</span> PROBLEM 26240</div>
              <h1>Springshed planning</h1>
              <p className="subtitle">Explore probable recharge suitability. Make every assumption visible.</p>
            </div>
            <div className="title-actions">
              <label className="scenario-select"><span>DEMO SCENARIO</span><select value={scenario} onChange={(event) => { setScenario(event.target.value as "complete" | "incomplete"); setSelectedSpring(null); }} aria-label="Select demo scenario">
                <option value="complete">Upper ridge · baseline</option>
                <option value="incomplete">Upper ridge · data gaps</option>
              </select><ChevronDown size={15} /></label>
              <button className="button-secondary" onClick={resetDemo}><RotateCcw size={15} /> Reset demo</button>
            </div>
          </div>

          <div className="synthetic-banner"><Sparkles size={15} /><strong>Synthetic demo</strong><span>All map layers and spring locations are illustrative—not field-verified or a real project area.</span><button aria-label="Learn about synthetic data" onClick={() => document.getElementById("data-sources")?.scrollIntoView({ behavior: "smooth" })}><CircleHelp size={15} /></button></div>

          <section className="metric-row" aria-label="Analysis overview">
            <MetricCard icon={<Activity size={18} />} label="Priority cells" value={String(highPriorityCount).padStart(2, "0")} detail="Relative score ≥ 70" tone="green" />
            <MetricCard icon={<Layers size={18} />} label="Factor coverage" value={`${coverageAverage}%`} detail={scenario === "complete" ? "Synthetic layer coverage" : "Several factor gaps shown"} tone="amber" />
            <MetricCard icon={<Waves size={18} />} label="Spring points" value={String(SPRINGS.length).padStart(2, "0")} detail="Synthetic · not verified" tone="blue" />
            <MetricCard icon={<ShieldCheck size={18} />} label="Model status" value="Baseline" detail="Weighted overlay · not ML" tone="violet" />
          </section>

          <div className="analysis-layout">
            <section className="map-card panel">
              <div className="panel-heading map-heading">
                <div><div className="panel-kicker">PROJECT AREA <span className="synthetic-tag">SYNTHETIC</span></div><h2>Upper ridge catchment</h2></div>
                <div className="map-tools">
                  <div className="search-wrap"><Search size={15} /><input aria-label="Search springs or grid cells" placeholder="Find a spring or cell" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
                    {searchResults.length > 0 && <div className="search-results">{searchResults.map((result) => <button key={result.id} onClick={() => selectSearchResult(result.id, result.kind)}>{result.kind === "spring" ? <Droplet size={14} /> : <Layers size={14} />}{result.label}</button>)}</div>}
                  </div>
                  <button className="icon-button map-icon" title="Layer controls" aria-label="Jump to map layer controls" onClick={() => document.getElementById("map-contents")?.scrollIntoView({ behavior: "smooth" })}><SlidersHorizontal size={16} /></button>
                </div>
              </div>

              <div className="map-area">
                <MapContainer key={scenario} crs={L.CRS.Simple} center={[260, 300]} zoom={-1.2} minZoom={-2} maxZoom={2} maxBounds={[[0, 0], [520, 620]]} maxBoundsViscosity={0.8} zoomControl={false} className="leaflet-map">
                  <MapClickHandler onSelect={selectGridCell} />
                  <Polygon positions={[[[30, 32], [70, 550], [155, 605], [440, 570], [490, 430], [458, 112], [330, 40], [30, 32]]]} pathOptions={{ color: "#749b75", weight: 2, dashArray: "7 7", fillColor: "#d8e8d2", fillOpacity: 0.12 }} />
                  {visibleLayers.includes("streams") && <>
                    <Polyline positions={[[476, 96], [430, 150], [388, 235], [330, 282], [276, 300], [211, 348], [150, 385], [80, 420]]} pathOptions={{ color: "#5ba4ad", weight: 3, opacity: 0.85 }} />
                    <Polyline positions={[[416, 478], [371, 430], [330, 365], [276, 300]]} pathOptions={{ color: "#83bdc1", weight: 2, opacity: 0.8 }} />
                    <Polyline positions={[[92, 154], [162, 201], [230, 245], [276, 300]]} pathOptions={{ color: "#83bdc1", weight: 2, opacity: 0.8 }} />
                  </>}
                  {visibleLayers.includes("suitability") && analysis.map((cell) => {
                    const selected = selectedCell.id === cell.id;
                    const color = cell.score === null ? "#e7e9e3" : scoreColor(cell.score);
                    const bounds: [[number, number], [number, number]] = [[cell.row * 100 + 18, cell.column * 100 + 18], [cell.row * 100 + 92, cell.column * 100 + 92]];
                    return <Rectangle key={cell.id} bounds={bounds} pathOptions={{
                      color: selected ? "#183b2b" : cell.coverage < 0.75 ? "#c4903d" : "#fffefa",
                      weight: selected ? 3 : 1.2,
                      fillColor: color,
                      fillOpacity: cell.score === null ? 0.25 : 0.74,
                      dashArray: cell.coverage < 0.75 ? "4 4" : undefined,
                    }} eventHandlers={{ click: () => selectGridCell(cell.id) }}>
                      <Tooltip sticky><strong>{formatCellName(cell)}</strong><br />{cell.score === null ? "No score — no active input data" : `${Math.round(cell.score)} relative score`}<br />{Math.round(cell.coverage * 100)}% weighted input coverage</Tooltip>
                    </Rectangle>;
                  })}
                  {visibleLayers.includes("springs") && SPRINGS.map((spring) => <CircleMarker
                    key={spring.id}
                    center={spring.position}
                    radius={selectedSpring === spring.id ? 9 : 7}
                    pathOptions={{ color: "#fffefa", weight: 2, fillColor: "#3286a0", fillOpacity: 1 }}
                    eventHandlers={{ click: () => { setSelectedSpring(spring.id); setSelectedId(""); } }}
                  ><Tooltip>{spring.name}<br />{spring.flow}</Tooltip></CircleMarker>)}
                  {visibleLayers.includes("field") && observations.map((observation) => {
                    const cell = grid.find((item) => item.id === observation.gridCell);
                    if (!cell) return null;
                    return <CircleMarker key={observation.id} center={[cell.row * 100 + 55, cell.column * 100 + 55]} radius={6} pathOptions={{ color: "#fff", weight: 2, fillColor: "#9c6cc2", fillOpacity: 1 }}><Tooltip>Field note · {observation.date}<br />{observation.kind}</Tooltip></CircleMarker>;
                  })}
                </MapContainer>
                <div className="map-north"><ArrowUpRight size={14} /><span>N</span></div>
                <div className="map-label label-ridge">NORTH RIDGE</div><div className="map-label label-forest">FOREST SLOPE</div><div className="map-label label-valley">LOWER HOLLOW</div>
                <div className="map-status"><span className="status-green" /> SCHEMATIC · NO GEOGRAPHIC SCALE</div>
                <button className="map-add-button" onClick={() => setShowForm(true)}><Plus size={15} /> Add field note</button>
              </div>

              <div className="map-footer">
                <div className="legend"><span className="legend-title">RELATIVE SUITABILITY</span><div className="legend-gradient" /><div className="legend-labels"><span>Lower</span><span>Higher</span></div></div>
                <div className="legend-keys"><span><i className="legend-spring" /> Spring</span><span><i className="legend-gap" /> Data gap</span><span><i className="legend-field" /> Field note</span></div>
              </div>
            </section>

            <aside className="right-column">
              <section className="panel suitability-panel">
                <div className="panel-heading compact-heading"><div><div className="panel-kicker">SELECTED LOCATION</div><h2>{selectedSpringItem ? selectedSpringItem.name : formatCellName(selectedCell)}</h2></div><button className="icon-button" title="Selection details"><ChevronDown size={16} /></button></div>
                {selectedSpringItem ? <div className="spring-detail"><span className="spring-icon"><Droplet size={17} /></span><div><strong>{selectedSpringItem.flow}</strong><p>Location and status are synthetic; no discharge reading is available.</p></div></div> : <>
                  <div className="score-overview">                  <div className="score-ring" style={{ "--score-progress": `${selectedCell.score ?? 0}%` } as CSSProperties}><span>{selectedCell.score === null ? "—" : Math.round(selectedCell.score)}</span></div><div><strong>Relative suitability</strong><p>Prioritization score · not a probability</p></div><span className={`priority-pill ${(selectedCell.score ?? 0) >= 70 ? "priority-high" : "priority-review"}`}>{(selectedCell.score ?? 0) >= 70 ? "Higher" : "Review"}</span></div>
                  <div className="coverage-row"><span>Weighted input coverage</span><strong>{Math.round(selectedCell.coverage * 100)}%</strong></div>
                  <div className="coverage-bar"><i style={{ width: `${selectedCell.coverage * 100}%` }} /></div>
                  <div className="sensitivity-note"><Activity size={14} /><span>Weight sensitivity range</span><strong>{sensitivity.min === null ? "No score" : `${Math.round(sensitivity.min)}–${Math.round(sensitivity.max ?? sensitivity.min)}`}</strong><span title="Each active factor weight is perturbed by ±20% individually, then normalized."><CircleHelp size={13} /></span></div>
                  <div className="detail-divider" />
                  <div className="factor-heading"><strong>Factor contribution</strong><span>Current normalized weights</span></div>
                  {activeFactors.map((factorId) => {
                    const factor = FACTORS.find((item) => item.id === factorId)!;
                    const score = selectedCell.factorScores[factorId];
                    return <div className="factor-row" key={factorId}><span className="factor-dot" style={{ background: factorColor(factorId) }} /><span className="factor-name">{factor.label}</span><span className="factor-value">{score === undefined ? "No data" : `${Math.round(score)}/100`}</span><span className="factor-weight">{Math.round(normalizedWeights[factorId] * 100)}%</span></div>;
                  })}
                  {activeFactors.length === 0 && <div className="empty-inline">Select at least one factor to calculate a score.</div>}
                  <div className="support-reasons"><strong><Check size={13} /> Evidence to review</strong><p>{selectedCell.score !== null && selectedCell.score >= 65 ? "Higher weighted proxy scores support further field review." : "Current factors do not strongly separate this cell; gather site evidence."} {selectedCell.coverage < 0.75 && "Input gaps widen uncertainty."}</p><span>Always requires hydrogeologist and local assessment</span></div>
                </>}
              </section>

              <section className="panel layers-panel" id="map-contents">
                <div className="panel-heading compact-heading"><div><div className="panel-kicker">MAP CONTENTS</div><h2>Layers & evidence</h2></div><Layers size={17} className="muted-icon" /></div>
                {LAYERS.map((layer) => <button key={layer.id} className="layer-row" onClick={() => toggleLayer(layer.id)} aria-pressed={visibleLayers.includes(layer.id)}>                <span className="layer-symbol" style={{ "--layer-color": layer.color } as CSSProperties}>{visibleLayers.includes(layer.id) ? <Eye size={15} /> : <EyeOff size={15} />}</span><span><strong>{layer.label}</strong><small>{layer.description}</small></span><span className={`toggle ${visibleLayers.includes(layer.id) ? "on" : ""}`}><i /></span></button>)}
                <div className="layer-source-link" id="data-sources"><button onClick={() => document.getElementById("source-details")?.scrollIntoView({ behavior: "smooth" })}><FileUp size={14} /> Review sources & upload points <ChevronRight size={14} /></button></div>
              </section>
            </aside>
          </div>

          <div className="lower-grid">
            <section className="panel factors-panel">
              <div className="panel-heading">
                <div><div className="panel-kicker">TRANSPARENT BASELINE</div><h2>Analysis factors</h2></div>
                <span className="method-badge"><SlidersHorizontal size={13} /> Weighted overlay · not ML</span>
              </div>
              <p className="section-description">Select available factors and adjust their relative influence. Missing cells are excluded, not treated as negative evidence.</p>
              <div className="factor-controls">{FACTORS.map((factor) => <div className={`factor-control ${activeFactors.includes(factor.id) ? "" : "factor-disabled"}`} key={factor.id}>
                <label className="factor-select"><input type="checkbox" checked={activeFactors.includes(factor.id)} onChange={() => toggleFactor(factor.id)} /><span className="custom-check"><Check size={12} /></span><span className="control-name">{factor.label}</span></label>
                <span className="factor-desc">{factor.direction}</span>
                <div className="weight-control"><input type="range" min="0" max="60" step="1" value={weights[factor.id]} disabled={!activeFactors.includes(factor.id)} onChange={(event) => setWeights((current) => ({ ...current, [factor.id]: Number(event.target.value) }))} aria-label={`${factor.label} weight`} style={{ "--range-color": factorColor(factor.id) } as CSSProperties} /><strong>{activeFactors.includes(factor.id) ? `${Math.round(normalizedWeights[factor.id] * 100)}%` : "Off"}</strong></div>
              </div>)}</div>
              <div className="analysis-footnote"><CircleHelp size={14} /><span>Scores are relative to this synthetic grid. They are not a calibrated recharge probability, a confirmed springshed boundary, or a works recommendation.</span></div>
            </section>

            <section className="panel candidates-panel">
              <div className="panel-heading"><div><div className="panel-kicker">FIELD REVIEW QUEUE</div><h2>Candidate areas <span className="count-pill">{sortedCandidates.length}</span></h2></div><button className="text-link" onClick={() => setSearchTerm("Grid")}>Explore <ChevronRight size={14} /></button></div>
              <p className="section-description">Highest relative scores with at least 50% weighted factor coverage.</p>
              <div className="candidate-list">{sortedCandidates.slice(0, 4).map((cell, index) => <button className={`candidate-row ${selectedId === cell.id ? "selected" : ""}`} key={cell.id} onClick={() => selectGridCell(cell.id)}>
                <span className="rank">{String(index + 1).padStart(2, "0")}</span><span className="candidate-info"><strong>{formatCellName(cell)}</strong><small>{Math.round(cell.coverage * 100)}% factor coverage · field verification required</small></span><span className="candidate-score">{Math.round(cell.score ?? 0)}<small>score</small></span><ChevronRight size={15} className="candidate-arrow" />
              </button>)}</div>
              <div className="caution-note"><AlertTriangle size={14} /><span>No hazard, land tenure, or construction constraints are assessed. Absence of a layer is not evidence of safety.</span></div>
            </section>
          </div>

          <section className="panel field-panel" id="field-records">
            <div className="panel-heading">
              <div><div className="panel-kicker">FIELD VALIDATION</div><h2>Observations & measurements</h2></div>
              <div className="field-actions"><button className="button-secondary" onClick={downloadExport} disabled={!observations.length}><Download size={15} /> Export JSON</button><button className="button-primary" onClick={() => setShowForm(true)}><Plus size={15} /> Add observation</button></div>
            </div>
            <div className="field-privacy"><ShieldCheck size={15} /><span>Records stay in this browser on this device. No account, sync, or external data transmission is configured. Do not enter identifying or sensitive community information.</span></div>
            {storageError && <div className="inline-error" role="alert"><AlertTriangle size={15} /> {storageError}</div>}
            {observations.length ? <div className="observations-list">{observations.map((observation) => <div className="observation-row" key={observation.id}>
              <span className="observation-mark"><MapPin size={15} /></span><div className="observation-main"><strong>{observation.kind} · {formatCellName(grid.find((cell) => cell.id === observation.gridCell) ?? { row: 0, column: 0 })}</strong><p>{observation.notes}</p><small>{observation.date}{observation.consent === "Community consent recorded" ? " · consent recorded" : " · consent not recorded"}</small></div>
              {observation.dischargeLpm !== undefined && <div className="observation-discharge"><strong>{observation.dischargeLpm}</strong><small>L/min</small></div>}
              <div className="compare-chip"><span>Score when recorded</span><strong>{observation.analysisScore === null ? "No score" : Math.round(observation.analysisScore)} <small>· {Math.round(observation.dataCoverage * 100)}% coverage</small></strong></div>
            </div>)}</div> : <div className="empty-observations"><span className="empty-icon"><MapPin size={18} /></span><div><strong>No field records yet</strong><p>Add an observation to compare site notes or future discharge measurements with the analysis snapshot.</p></div><button className="text-link" onClick={() => setShowForm(true)}>Start a field record <ChevronRight size={14} /></button></div>}
            <div className="comparison-foot"><Activity size={14} /><span>Each saved record stores the selected cell’s score and coverage at entry time. This supports later comparison; it is not model validation.</span></div>
          </section>

          <section className="panel sources-panel" id="source-details">
            <div className="panel-heading"><div><div className="panel-kicker">PROVENANCE & DATA QUALITY</div><h2>What the demo knows—and doesn’t</h2></div><span className="synthetic-tag large-tag">NO PUBLIC DATA CONNECTED</span></div>
            <div className="source-table-wrap"><table className="source-table"><thead><tr><th>Input layer</th><th>Source & date</th><th>Scale / CRS</th><th>Coverage / quality</th></tr></thead><tbody>
              {FACTORS.map((factor) => <tr key={factor.id}><td><span className="source-dot" style={{ background: factorColor(factor.id) }} />{factor.label}</td><td><span className="source-synthetic">Synthetic demo values</span><small>No external source / date</small></td><td><span>Illustrative 6 × 5 grid</span><small>Local schematic; no CRS</small></td><td>{factor.id === "rainfall" && scenario === "incomplete" || factor.id === "geology" && scenario === "incomplete" ? <span className="quality-gap"><AlertTriangle size={13} /> Partial cells · missing values excluded</span> : <span className="quality-complete"><Check size={13} /> Complete within demo grid</span>}<small>Not observed or verified</small></td></tr>)}
              <tr><td><span className="source-dot source-blue" />Spring points</td><td><span className="source-synthetic">Synthetic point locations</span><small>No source / date / discharge series</small></td><td><span>Local schematic positions</span><small>Not geographic coordinates</small></td><td><span className="quality-gap"><AlertTriangle size={13} /> Unverified sample points</span><small>Not for field navigation</small></td></tr>
            </tbody></table></div>
            <div className="upload-area"><div className="upload-copy"><FileUp size={17} /><div><strong>Import point observations (GeoJSON / CSV)</strong><p>GeoJSON Point features in WGS84 or CSV with longitude, latitude, and EPSG:4326. Points are validated and kept in memory, but not scored or overlaid on this abstract grid.</p></div></div><label className="button-secondary upload-button">Choose file<input type="file" accept=".geojson,.json,.csv,application/geo+json,text/csv" onChange={importFile} /></label></div>
            {importError && <div className="inline-error" role="alert"><AlertTriangle size={15} />{importError}</div>}
            {importMessage && <div className="inline-success" role="status"><Check size={15} />{importMessage}</div>}
            {importedPoints.length > 0 && <div className="imported-list"><strong>{importedPoints.length} imported point{importedPoints.length === 1 ? "" : "s"} (not scored)</strong>{importedPoints.slice(0, 5).map((point) => <span key={`${point.sourceName}-${point.id}`}>{point.label} <small>{point.longitude.toFixed(4)}, {point.latitude.toFixed(4)} · {point.sourceName}</small></span>)}</div>}
          </section>

          <footer className="app-footer"><span><Droplet size={14} /> Springwise · SIH problem 26240 prototype</span><span>Evidence-aware planning support · No real-world validation</span><button onClick={downloadExport}>Export local field records <Download size={13} /></button></footer>
        </div>
      </main>

      {showForm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}>
        <section className="observation-modal" role="dialog" aria-modal="true" aria-labelledby="observation-title">
          <div className="modal-header"><div><span className="panel-kicker">LOCAL FIELD RECORD</span><h2 id="observation-title">Add an observation</h2></div><button className="icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={18} /></button></div>
          <p className="modal-intro">Capture what you observe in the field. This device stores the record locally; sync is not enabled.</p>
          <form onSubmit={saveObservation}>
            <label className="form-label">Observation type<select value={form.kind} onChange={(event) => setForm((current) => ({ ...current, kind: event.target.value as ObservationKind }))}><option>Spring condition</option><option>Discharge measurement</option><option>Terrain / land cover</option></select></label>
            <div className="form-two"><label className="form-label">Observation date<input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} /></label><label className="form-label">Selected grid cell<select value={form.gridCell} onChange={(event) => setForm((current) => ({ ...current, gridCell: event.target.value }))}>{grid.map((cell) => <option key={cell.id} value={cell.id}>{formatCellName(cell)}</option>)}</select></label></div>
            {form.kind === "Discharge measurement" && <label className="form-label">Discharge (L/min)<input type="number" min="0.01" max="100000" step="any" value={form.dischargeLpm} onChange={(event) => setForm((current) => ({ ...current, dischargeLpm: event.target.value }))} placeholder="e.g. 8.5" /></label>}
            <label className="form-label">Observation notes<textarea value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Describe the observed condition. Avoid names or identifying details." maxLength={1000} rows={3} /></label>
            <label className="form-label">Consent status (optional)<select value={form.consent} onChange={(event) => setForm((current) => ({ ...current, consent: event.target.value as FieldObservation["consent"] }))}><option>Not collected</option><option>Community consent recorded</option></select><span className="field-hint">Record only after informed consent. This status is not verified; do not include personal identity details.</span></label>
            <div className="gps-box"><div><MapPin size={15} /><span>{gps ? `${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}` : "GPS location not attached"}</span></div><button type="button" className="text-link" onClick={attachGps}>{gps ? "Refresh GPS" : "Attach GPS"}</button></div>
            {gpsMessage && <div className={gps ? "inline-success" : "inline-error"} role="status">{gpsMessage}</div>}
            <div className="snapshot-box"><Activity size={15} /><span>Analysis snapshot for {formatCellName(grid.find((cell) => cell.id === form.gridCell) ?? { row: 0, column: 0 })}</span><strong>{analysis.find((cell) => cell.id === form.gridCell)?.score === null ? "No score" : Math.round(analysis.find((cell) => cell.id === form.gridCell)?.score ?? 0)}</strong><small>· {Math.round((analysis.find((cell) => cell.id === form.gridCell)?.coverage ?? 0) * 100)}% coverage</small></div>
            {formError && <div className="inline-error" role="alert"><AlertTriangle size={14} />{formError}</div>}
            <div className="modal-actions"><button type="button" className="button-secondary" onClick={() => setShowForm(false)}>Cancel</button><button className="button-primary" type="submit"><Check size={15} /> Save on this device</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
}

function MetricCard({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string; detail: string; tone: string }) {
  return <div className="metric-card"><span className={`metric-icon ${tone}`}>{icon}</span><div className="metric-content"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div><span className="metric-trend">{tone === "amber" ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}</span></div>;
}

function MapClickHandler({ onSelect }: { onSelect: (id: string) => void }) {
  useMapEvents({
    click(event) {
      const row = Math.floor(event.latlng.lat / 100);
      const column = Math.floor(event.latlng.lng / 100);
      if (row >= 0 && row < 5 && column >= 0 && column < 6) onSelect(`cell-${row}-${column}`);
    },
  });
  return null;
}

function scoreColor(score: number): string {
  if (score >= 80) return "#4d9068";
  if (score >= 70) return "#72a978";
  if (score >= 60) return "#a7bf77";
  if (score >= 50) return "#d0c77c";
  return "#d5b782";
}

function factorColor(factor: FactorId): string {
  switch (factor) {
    case "slope": return "#598c6b";
    case "geology": return "#bc8752";
    case "rainfall": return "#579aaf";
    case "landCover": return "#8a9d58";
  }
}

export default App;
