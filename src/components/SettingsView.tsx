import { useEffect, useState } from "react";

import type { AppSettings } from "../../shared/types";
import { api } from "../lib/api";

type SettingsViewProps = {
  settings: AppSettings;
  onSaved: (settings: AppSettings) => void;
};

export function SettingsView({ settings, onSaved }: SettingsViewProps) {
  const [formState, setFormState] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setFormState(settings);
  }, [settings]);

  async function handleSave(): Promise<void> {
    setSaving(true);
    setMessage("");
    setErrorMessage("");

    try {
      const nextSettings = await api.saveSettings({
        ...formState,
        retentionDays: formState.retentionDays ?? null,
      });
      setFormState(nextSettings);
      onSaved(nextSettings);
      setMessage("Settings were saved to the local app-data folder.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Settings</span>
            <h2>Local service defaults</h2>
          </div>
          <button type="button" className="primary-button" disabled={saving} onClick={() => void handleSave()}>
            {saving ? "Saving..." : "Save settings"}
          </button>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>Local base URL</span>
            <input
              type="url"
              value={formState.endpoints.local}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  endpoints: {
                    ...current.endpoints,
                    local: event.target.value,
                  },
                }))
              }
            />
          </label>

          <label className="field">
            <span>Dev base URL</span>
            <input
              type="url"
              value={formState.endpoints.dev}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  endpoints: {
                    ...current.endpoints,
                    dev: event.target.value,
                  },
                }))
              }
            />
          </label>

          <label className="field">
            <span>Custom base URL</span>
            <input
              type="url"
              placeholder="Optional custom override"
              value={formState.endpoints.custom}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  endpoints: {
                    ...current.endpoints,
                    custom: event.target.value,
                  },
                }))
              }
            />
          </label>

          <label className="field">
            <span>Retention policy (days)</span>
            <input
              type="number"
              min={1}
              placeholder="Blank keeps history indefinitely"
              value={formState.retentionDays ?? ""}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  retentionDays: event.target.value ? Number(event.target.value) : null,
                }))
              }
            />
          </label>

          <label className="field">
            <span>File size warning (MB)</span>
            <input
              type="number"
              min={1}
              value={formState.maxStoredFileSizeWarningMb}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  maxStoredFileSizeWarningMb: Number(event.target.value) || 1,
                }))
              }
            />
          </label>

          <label className="field">
            <span>Default export format</span>
            <select
              value={formState.exportFormat}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  exportFormat: event.target.value === "csv" ? "csv" : "json",
                }))
              }
            >
              <option value="json">JSON</option>
              <option value="csv">CSV</option>
            </select>
          </label>
        </div>

        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={formState.hideRawJsonByDefault}
            onChange={(event) =>
              setFormState((current) => ({
                ...current,
                hideRawJsonByDefault: event.target.checked,
              }))
            }
          />
          <span>Hide raw upstream JSON by default in the run detail screen.</span>
        </label>

        <p className="muted-copy">
          Stored history, response artifacts, and uploaded file copies are written by the local
          companion service into the machine-local app-data folder.
        </p>

        {message ? <p className="callout callout-success">{message}</p> : null}
        {errorMessage ? <p className="callout callout-danger">{errorMessage}</p> : null}
      </section>
    </div>
  );
}
