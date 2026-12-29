import { useEffect, useState } from "react";

export type RouteId = "overview" | "analysis" | "sources" | "field" | "reports";
export const ROUTES: RouteId[] = ["overview", "analysis", "sources", "field", "reports"];

function readRoute(): RouteId {
  const value = window.location.hash.replace(/^#\/?/, "") as RouteId;
  return ROUTES.includes(value) ? value : "overview";
}

/** Minimal hash router: no dependency, works from any static host and offline. */
export function useHashRoute(): [RouteId, (route: RouteId) => void] {
  const [route, setRoute] = useState<RouteId>(readRoute);
  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return [route, (next) => { window.location.hash = `/${next}`; }];
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export type OfflineReadiness = "unsupported" | "development" | "installing" | "ready" | "failed";

/** Reports whether the production service worker controls the page (i.e. the app shell is cached). */
export function useOfflineReadiness(): OfflineReadiness {
  const [state, setState] = useState<OfflineReadiness>(() => {
    if (!("serviceWorker" in navigator)) return "unsupported";
    if (!import.meta.env.PROD) return "development";
    return navigator.serviceWorker.controller ? "ready" : "installing";
  });
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
    navigator.serviceWorker.ready.then(() => setState("ready")).catch(() => setState("failed"));
    const onChange = () => setState(navigator.serviceWorker.controller ? "ready" : "installing");
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", onChange);
  }, []);
  return state;
}
