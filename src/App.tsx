import { startTransition, useEffect, useMemo, useState } from "react";

import type { AppSettings } from "../shared/types";
import { HistoryView } from "./components/HistoryView";
import { RunDetailsView } from "./components/RunDetailsView";
import { RunTester } from "./components/RunTester";
import { SettingsView } from "./components/SettingsView";
import { StatsView } from "./components/StatsView";
import { api } from "./lib/api";
import { AppRoute, parseHashRoute, routeToHash } from "./lib/hashRouter";

const navigationItems: Array<{ label: string; route: AppRoute }> = [
  { label: "Run Test", route: { name: "run" } },
  { label: "History", route: { name: "history" } },
  { label: "Stats", route: { name: "stats" } },
  { label: "Settings", route: { name: "settings" } },
];

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const handleHashChange = () => {
      startTransition(() => {
        setRoute(parseHashRoute(window.location.hash));
      });
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    let ignore = false;
    setLoadingSettings(true);
    setErrorMessage("");

    api
      .getSettings()
      .then((payload) => {
        if (!ignore) {
          setSettings(payload);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setErrorMessage(error instanceof Error ? error.message : "Failed to load settings.");
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoadingSettings(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  const activeLabel = useMemo(() => {
    if (route.name === "details") {
      return "History";
    }

    return navigationItems.find((item) => item.route.name === route.name)?.label ?? "Run Test";
  }, [route.name]);

  const currentSection = route.name === "details" ? "history" : route.name;

  function navigate(nextRoute: AppRoute): void {
    const targetHash = routeToHash(nextRoute);
    if (window.location.hash === targetHash) {
      setRoute(nextRoute);
      return;
    }

    startTransition(() => {
      window.location.hash = targetHash;
    });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <span className="eyebrow">Internal QA</span>
          <h1>PII Miner Tester</h1>
          <p>Track uploads, inspect results, and keep a durable local record of every run.</p>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          {navigationItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={item.route.name === currentSection ? "nav-button active" : "nav-button"}
              onClick={() => navigate(item.route)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footnote">
          <span>Status</span>
          <strong>{loadingSettings ? "Loading settings..." : "Local service driven"}</strong>
        </div>
      </aside>

      <main className="content-shell">
        <header className="topbar">
          <div>
            <span className="eyebrow">Workspace</span>
            <h2>{route.name === "details" ? `Run ${route.runId}` : activeLabel}</h2>
          </div>
          {settings ? (
            <div className="topbar-note">
              <span>Local</span>
              <strong>{settings.endpoints.local}</strong>
            </div>
          ) : null}
        </header>

        {errorMessage ? <p className="callout callout-danger">{errorMessage}</p> : null}
        {loadingSettings && !settings ? <p className="callout">Loading application settings...</p> : null}

        {settings ? (
          <>
            {route.name === "run" ? (
              <RunTester
                settings={settings}
                onOpenRun={(runId) => navigate({ name: "details", runId })}
                onOpenSettings={() => navigate({ name: "settings" })}
              />
            ) : null}

            {route.name === "history" ? (
              <HistoryView onOpenRun={(runId) => navigate({ name: "details", runId })} />
            ) : null}

            {route.name === "details" ? (
              <RunDetailsView
                runId={route.runId}
                hideRawJsonByDefault={settings.hideRawJsonByDefault}
                onOpenRun={(runId) => navigate({ name: "details", runId })}
              />
            ) : null}

            {route.name === "stats" ? <StatsView defaultFormat={settings.exportFormat} /> : null}

            {route.name === "settings" ? (
              <SettingsView
                settings={settings}
                onSaved={(nextSettings) => {
                  setSettings(nextSettings);
                }}
              />
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
