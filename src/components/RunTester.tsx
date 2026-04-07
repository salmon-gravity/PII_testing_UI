import { useEffect, useMemo, useState } from "react";

import type { AppSettings, EnvironmentKey, RunRecord } from "../../shared/types";
import { api } from "../lib/api";
import {
  formatDateTime,
  formatDuration,
  formatFileSize,
  formatLabel,
  outcomeLabel,
  outcomeTone,
} from "../lib/format";
import { ReviewPanel } from "./ReviewPanel";

type RunTesterProps = {
  settings: AppSettings;
  onOpenRun: (runId: string) => void;
  onOpenSettings: () => void;
};

type SavedPreset = {
  environmentKey: EnvironmentKey;
  filePath: string;
  notes: string;
  customBaseUrl: string;
};

const PRESET_STORAGE_KEY = "pii-miner-tester:last-preset";

function ResultPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "success" | "warning" | "danger" | "neutral";
}) {
  return <span className={`pill pill-${tone}`}>{label}</span>;
}

export function RunTester({ settings, onOpenRun, onOpenSettings }: RunTesterProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [environmentKey, setEnvironmentKey] = useState<EnvironmentKey>("dev");
  const [customBaseUrl, setCustomBaseUrl] = useState(settings.endpoints.custom);
  const [filePath, setFilePath] = useState("");
  const [notes, setNotes] = useState("");
  const [latestRun, setLatestRun] = useState<RunRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    const rawPreset = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (!rawPreset) {
      return;
    }

    try {
      const parsed = JSON.parse(rawPreset) as SavedPreset;
      setEnvironmentKey(parsed.environmentKey);
      setFilePath(parsed.filePath);
      setNotes(parsed.notes);
      setCustomBaseUrl(parsed.customBaseUrl || settings.endpoints.custom);
    } catch {
      window.localStorage.removeItem(PRESET_STORAGE_KEY);
    }
  }, [settings.endpoints.custom]);

  const activeBaseUrl =
    environmentKey === "custom"
      ? customBaseUrl.trim()
      : settings.endpoints[environmentKey].trim();

  const fileWarning = useMemo(() => {
    if (!selectedFile) {
      return "";
    }

    const warningLimit = settings.maxStoredFileSizeWarningMb * 1024 * 1024;
    if (selectedFile.size <= warningLimit) {
      return "";
    }

    return `This file is larger than the configured warning threshold of ${settings.maxStoredFileSizeWarningMb} MB.`;
  }, [selectedFile, settings.maxStoredFileSizeWarningMb]);

  async function submitCurrentSelection(): Promise<void> {
    if (!selectedFile) {
      setErrorMessage("Choose a file before sending a test run.");
      return;
    }

    if (environmentKey === "custom" && !customBaseUrl.trim()) {
      setErrorMessage("Custom base URL is required when the Custom environment is selected.");
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("environmentKey", environmentKey);

    if (filePath.trim()) {
      formData.append("file_path", filePath.trim());
    }

    if (notes.trim()) {
      formData.append("notes", notes.trim());
    }

    if (environmentKey === "custom") {
      formData.append("customBaseUrl", customBaseUrl.trim());
    }

    setIsSubmitting(true);
    setErrorMessage("");
    setSavedMessage("");

    try {
      const runRecord = await api.detect(formData);
      setLatestRun(runRecord);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to complete this test run.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function savePreset(): void {
    const preset: SavedPreset = {
      environmentKey,
      filePath,
      notes,
      customBaseUrl,
    };

    window.localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(preset));
    setSavedMessage("Current request settings were saved locally for the next session.");
  }

  const summary = latestRun?.summary;

  return (
    <div className="view-stack">
      <section className="hero-card">
        <div className="hero-copy">
          <span className="eyebrow">PII Miner QA Console</span>
          <h1>Run controlled uploads against the detect API and keep a local audit trail.</h1>
          <p>
            The browser sends files to the local companion service, which stores the uploaded
            artifact, proxies the API call, and records the full response history under local app
            data.
          </p>
        </div>
        <div className="hero-actions">
          <div className="hero-stat">
            <span>Active target</span>
            <strong>{activeBaseUrl || "Configure a base URL"}</strong>
          </div>
          <button type="button" className="secondary-button" onClick={onOpenSettings}>
            Open settings
          </button>
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Run Test</span>
            <h2>Upload a single document or image</h2>
          </div>
          <div className="section-actions">
            <button type="button" className="secondary-button" onClick={savePreset}>
              Save rerun preset
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => void submitCurrentSelection()}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Running..." : "Send test"}
            </button>
          </div>
        </div>

        <div className="form-grid">
          <label className="field field-dropzone">
            <span>File upload</span>
            <input
              type="file"
              onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
            />
            <strong>{selectedFile ? selectedFile.name : "Choose a file"}</strong>
            <small>Supports the file types described in `api_details.md`.</small>
          </label>

          <label className="field">
            <span>Environment</span>
            <select
              value={environmentKey}
              onChange={(event) => setEnvironmentKey(event.target.value as EnvironmentKey)}
            >
              <option value="local">Local</option>
              <option value="dev">Dev</option>
              <option value="custom">Custom</option>
            </select>
          </label>

          <label className="field">
            <span>Logical file_path</span>
            <input
              type="text"
              placeholder="/uploads/customer/pan_card.jpg"
              value={filePath}
              onChange={(event) => setFilePath(event.target.value)}
            />
          </label>

          <label className="field">
            <span>Notes</span>
            <textarea
              rows={3}
              placeholder="What are you trying to validate with this file?"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
        </div>

        {environmentKey === "custom" ? (
          <label className="field">
            <span>Custom base URL</span>
            <input
              type="url"
              placeholder="http://localhost:8001"
              value={customBaseUrl}
              onChange={(event) => setCustomBaseUrl(event.target.value)}
            />
          </label>
        ) : null}

        {selectedFile ? (
          <div className="info-strip">
            <span>{selectedFile.type || "application/octet-stream"}</span>
            <span>{formatFileSize(selectedFile.size)}</span>
            <span>{selectedFile.name.split(".").pop()?.toLowerCase() || "no extension"}</span>
          </div>
        ) : null}

        {fileWarning ? <p className="callout callout-warning">{fileWarning}</p> : null}
        {savedMessage ? <p className="callout callout-success">{savedMessage}</p> : null}
        {errorMessage ? <p className="callout callout-danger">{errorMessage}</p> : null}
      </section>

      {summary ? (
        <section className="stagger-grid two-column-grid">
          <article className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Request Summary</span>
                <h2>{summary.request.fileName}</h2>
              </div>
              <ResultPill
                label={outcomeLabel(summary.derived.outcomeCategory)}
                tone={outcomeTone(summary.derived.outcomeCategory)}
              />
            </div>

            <dl className="meta-grid">
              <div>
                <dt>Run ID</dt>
                <dd>{summary.runId}</dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatDateTime(summary.createdAt)}</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{formatDuration(summary.timing.durationMs)}</dd>
              </div>
              <div>
                <dt>HTTP status</dt>
                <dd>{summary.transport.httpStatus ?? "n/a"}</dd>
              </div>
              <div>
                <dt>Response code</dt>
                <dd>{summary.api.responseCode}</dd>
              </div>
              <div>
                <dt>Response message</dt>
                <dd>{summary.api.responseMessage}</dd>
              </div>
            </dl>

            <div className="section-actions">
              <button type="button" className="secondary-button" onClick={() => onOpenRun(summary.runId)}>
                Open run detail
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => void submitCurrentSelection()}
                disabled={isSubmitting || !selectedFile}
              >
                Re-run same request
              </button>
              <a className="text-link" href={api.downloadResponseUrl(summary.runId)}>
                Download stored response
              </a>
            </div>
          </article>

          <article className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Classification Result</span>
                <h2>{summary.raw.predDocumentType || "No document type predicted"}</h2>
              </div>
              <ResultPill
                label={summary.raw.predBinaryLabel ? formatLabel(summary.raw.predBinaryLabel) : "No label"}
                tone={summary.raw.predBinaryLabel === "sensitive" ? "success" : "neutral"}
              />
            </div>

            <div className="chip-wrap">
              {summary.result.exactNames.length > 0 ? (
                summary.result.exactNames.map((name) => (
                  <ResultPill key={name} label={name} tone="success" />
                ))
              ) : (
                <ResultPill label="No exact matches" />
              )}
            </div>

            <div className="chip-wrap">
              {summary.result.probableNames.length > 0 ? (
                summary.result.probableNames.map((name) => (
                  <ResultPill key={name} label={name} tone="warning" />
                ))
              ) : (
                <ResultPill label="No probable matches" />
              )}
            </div>

            {latestRun.error ? (
              <p className="callout callout-danger">
                {latestRun.error.kind === "transport" ? "Transport failure" : "Unexpected response"}:
                {" "}
                {latestRun.error.message}
              </p>
            ) : null}
          </article>

          <article className="panel">
            <div className="section-head">
              <div>
                <span className="eyebrow">Raw Results</span>
                <h2>Classifier telemetry</h2>
              </div>
            </div>

            <dl className="meta-grid">
              <div>
                <dt>Predicted type</dt>
                <dd>{summary.raw.predDocumentType || "-"}</dd>
              </div>
              <div>
                <dt>Raw type</dt>
                <dd>{summary.raw.rawDocumentType || "-"}</dd>
              </div>
              <div>
                <dt>Score</dt>
                <dd>{summary.raw.documentTypeScore.toFixed(4)}</dd>
              </div>
              <div>
                <dt>Subtype source</dt>
                <dd>{summary.raw.subtypeSource || "-"}</dd>
              </div>
            </dl>

            <div className="score-list">
              {summary.raw.topLabels.length > 0 ? (
                summary.raw.topLabels.map((label) => (
                  <div key={`${label.label}-${label.score}`} className="score-row">
                    <span>{label.label}</span>
                    <strong>{label.score.toFixed(4)}</strong>
                  </div>
                ))
              ) : (
                <p className="muted-copy">No classifier top-label breakdown was returned.</p>
              )}
            </div>
          </article>

          <ReviewPanel
            runId={summary.runId}
            review={summary.review}
            onSaved={(updatedRecord) => setLatestRun(updatedRecord)}
          />
        </section>
      ) : null}
    </div>
  );
}
