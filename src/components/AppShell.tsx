import type { ReactNode } from "react";
import { BarChart3, Database, Droplet, FileText, LayoutDashboard, MapPin, Wifi, WifiOff } from "lucide-react";
import type { OfflineReadiness, RouteId } from "../hooks/useBrowser";

const NAV: Array<{ id: RouteId; label: string; icon: ReactNode }> = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={18} /> },
  { id: "analysis", label: "Suitability analysis", icon: <BarChart3 size={18} /> },
  { id: "sources", label: "Data sources", icon: <Database size={18} /> },
  { id: "field", label: "Field observations", icon: <MapPin size={18} /> },
  { id: "reports", label: "Saved analysis & reports", icon: <FileText size={18} /> },
];

export function AppShell({ route, onNavigate, online, offline, observationCount, importedCount, lastSavedAt, storageAvailable, children }: {
  route: RouteId; onNavigate: (route: RouteId) => void; online: boolean; offline: OfflineReadiness;
  observationCount: number; importedCount: number; lastSavedAt: string | null; storageAvailable: boolean; children: ReactNode;
}) {
  const counts: Partial<Record<RouteId, number>> = { field: observationCount, sources: importedCount };
  const offlineText = {
    ready: "App shell cached for offline use",
    installing: "Caching app shell…",
    development: "Offline cache off in dev mode",
    unsupported: "Offline cache unsupported",
    failed: "Offline cache unavailable",
  }[offline];
  return (
    <div className="shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><Droplet size={20} fill="currentColor" /></span>
          <span><strong>Springwise</strong><small>Springshed planning prototype</small></span>
        </div>
        <nav>
          <ul className="nav-list">
            {NAV.map((item) => (
              <li key={item.id}>
                <a href={`#/${item.id}`} className={`nav-link ${route === item.id ? "active" : ""}`} aria-current={route === item.id ? "page" : undefined}
                  onClick={(event) => { event.preventDefault(); onNavigate(item.id); }}>
                  {item.icon}<span className="nav-text">{item.label}</span>
                  {counts[item.id] ? <span className="nav-count" aria-label={`${counts[item.id]} items`}>{counts[item.id]}</span> : null}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar-foot">
          <p className="boundary-note"><strong>Planning support, not prescription.</strong> Scores rank synthetic cells for field review. Any intervention needs a qualified hydrogeologist and local assessment.</p>
        </div>
      </aside>
      <div className="main-col">
        <header className="topbar">
          <span className="tag tag-synthetic">Synthetic demo data</span>
          <div className="status-group" role="status" aria-live="polite">
            <span className={`status-pill ${online ? "ok" : "warn"}`}>{online ? <Wifi size={14} /> : <WifiOff size={14} />}{online ? "Online" : "Offline"}</span>
            <span className="status-pill muted" title="The service worker caches the built app files only.">{offlineText}</span>
            <span className="status-pill muted">{storageAvailable ? (lastSavedAt ? `Saved on this device ${new Date(lastSavedAt).toLocaleTimeString()}` : "Records saved on this device only") : "Device storage unavailable"}</span>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="content">{children}</main>
        <footer className="app-footer">Springwise · SIH problem 26240 prototype · Synthetic inputs · No real-world validation · No construction guidance</footer>
      </div>
      <nav className="bottom-nav" aria-label="Workspace navigation (mobile)">
        {NAV.map((item) => (
          <a key={item.id} href={`#/${item.id}`} className={route === item.id ? "active" : ""} aria-current={route === item.id ? "page" : undefined}
            onClick={(event) => { event.preventDefault(); onNavigate(item.id); }}>
            {item.icon}<span>{item.label.split(" ")[0]}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
