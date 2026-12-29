import { useEffect, useRef } from "react";
import { AppShell } from "./components/AppShell";
import { useHashRoute, useOfflineReadiness, useOnlineStatus } from "./hooks/useBrowser";
import { useWorkspace } from "./hooks/useWorkspace";
import { OverviewView } from "./features/overview/OverviewView";
import { AnalysisView } from "./features/analysis/AnalysisView";
import { SourcesView } from "./features/sources/SourcesView";
import { FieldView } from "./features/field/FieldView";
import { ReportsView } from "./features/reports/ReportsView";

const TITLES = {
  overview: "Overview",
  analysis: "Suitability analysis",
  sources: "Data sources",
  field: "Field observations",
  reports: "Saved analysis & reports",
};

function App() {
  const workspace = useWorkspace();
  const [route, navigate] = useHashRoute();
  const online = useOnlineStatus();
  const offline = useOfflineReadiness();
  const firstRender = useRef(true);

  useEffect(() => {
    document.title = `${TITLES[route]} · Springwise`;
    if (firstRender.current) { firstRender.current = false; return; }
    // Move focus to the new page heading region for keyboard and screen-reader users.
    document.getElementById("main")?.focus();
    window.scrollTo({ top: 0 });
  }, [route]);

  return (
    <AppShell route={route} onNavigate={navigate} online={online} offline={offline}
      observationCount={workspace.observations.length} importedCount={workspace.importedPoints.length}
      lastSavedAt={workspace.lastSavedAt} storageAvailable={workspace.storageAvailable}>
      {route === "overview" && <OverviewView ws={workspace} navigate={navigate} />}
      {route === "analysis" && <AnalysisView ws={workspace} navigate={navigate} />}
      {route === "sources" && <SourcesView ws={workspace} />}
      {route === "field" && <FieldView ws={workspace} />}
      {route === "reports" && <ReportsView ws={workspace} />}
    </AppShell>
  );
}

export default App;
