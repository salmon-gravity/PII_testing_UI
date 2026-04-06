import { useDeferredValue, useEffect, useMemo, useState } from "react";

import type { HistoryQuery, HistoryResponse } from "../../shared/types";
import { api } from "../lib/api";
import {
  formatDateTime,
  formatDuration,
  formatFileSize,
  outcomeLabel,
  outcomeTone,
  reviewLabel,
  reviewTone,
} from "../lib/format";

type HistoryViewProps = {
  onOpenRun: (runId: string) => void;
};

const PAGE_SIZE = 12;

function StatusPill({ label, tone }: { label: string; tone: "success" | "warning" | "danger" | "neutral" }) {
  return <span className={`pill pill-${tone}`}>{label}</span>;
}

function truncateRemark(remark: string): string {
  const trimmed = remark.trim();
  if (trimmed.length <= 70) {
    return trimmed;
  }

  return `${trimmed.slice(0, 67)}...`;
}

type ClearHistoryModalProps = {
  password: string;
  errorMessage: string;
  isClearing: boolean;
  onPasswordChange: (password: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
};

function ClearHistoryModal({
  password,
  errorMessage,
  isClearing,
  onPasswordChange,
  onCancel,
  onConfirm,
}: ClearHistoryModalProps) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-history-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="section-head">
          <div>
            <span className="eyebrow">Destructive Action</span>
            <h2 id="clear-history-title">Clear local history</h2>
          </div>
        </div>

        <p className="modal-copy">
          This permanently deletes all stored history entries, uploaded file copies, and response
          artifacts from the local history store. Settings and exported files will remain.
        </p>

        <label className="field">
          <span>Password</span>
          <input
            autoFocus
            type="password"
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            placeholder="Enter password"
          />
        </label>

        {errorMessage ? <p className="callout callout-danger">{errorMessage}</p> : null}

        <div className="section-actions modal-actions">
          <button type="button" className="secondary-button" disabled={isClearing} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={isClearing || password.trim().length === 0}
            onClick={onConfirm}
          >
            {isClearing ? "Clearing..." : "Clear permanently"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function HistoryView({ onOpenRun }: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<HistoryQuery>({
    page: 1,
    pageSize: PAGE_SIZE,
    sortBy: "createdAt",
    sortDirection: "desc",
  });
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [clearPassword, setClearPassword] = useState("");
  const [clearErrorMessage, setClearErrorMessage] = useState("");
  const [isClearingHistory, setIsClearingHistory] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const query = useMemo(
    () => ({
      ...filters,
      search: deferredSearch,
    }),
    [deferredSearch, filters],
  );

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setErrorMessage("");

    api
      .getHistory(query)
      .then((payload) => {
        if (!ignore) {
          setHistory(payload);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setErrorMessage(error instanceof Error ? error.message : "Failed to load history.");
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [query, reloadToken]);

  function updateFilter(name: keyof HistoryQuery, value: string): void {
    setFilters((current) => ({
      ...current,
      page: 1,
      [name]: value,
    }));
  }

  function changePage(nextPage: number): void {
    setFilters((current) => ({
      ...current,
      page: Math.max(1, nextPage),
    }));
  }

  function openClearModal(): void {
    setIsClearModalOpen(true);
    setClearPassword("");
    setClearErrorMessage("");
  }

  function closeClearModal(): void {
    if (isClearingHistory) {
      return;
    }

    setIsClearModalOpen(false);
    setClearPassword("");
    setClearErrorMessage("");
  }

  async function handleClearHistory(): Promise<void> {
    if (!clearPassword.trim()) {
      return;
    }

    setIsClearingHistory(true);
    setClearErrorMessage("");

    try {
      const response = await api.clearHistory(clearPassword);
      setSuccessMessage(
        `Cleared ${response.clearedRunCount} history ${
          response.clearedRunCount === 1 ? "record" : "records"
        }.`,
      );
      setErrorMessage("");
      setHistory({
        items: [],
        total: 0,
        page: 1,
        pageSize: PAGE_SIZE,
      });
      setFilters((current) => ({
        ...current,
        page: 1,
      }));
      setIsClearModalOpen(false);
      setClearPassword("");
      setReloadToken((current) => current + 1);
    } catch (error) {
      setClearErrorMessage(
        error instanceof Error ? error.message : "Failed to clear stored history.",
      );
    } finally {
      setIsClearingHistory(false);
    }
  }

  const pageCount = history ? Math.max(1, Math.ceil(history.total / history.pageSize)) : 1;

  return (
    <div className="view-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">History</span>
            <h2>Stored test runs</h2>
          </div>
          <div className="section-actions">
            <a className="secondary-button text-link-button" href={api.exportHistoryUrl({ ...query, format: "json" })}>
              Export JSON
            </a>
            <a className="secondary-button text-link-button" href={api.exportHistoryUrl({ ...query, format: "csv" })}>
              Export CSV
            </a>
            <button type="button" className="danger-button" onClick={openClearModal}>
              Clear history
            </button>
          </div>
        </div>

        <div className="filter-grid">
          <label className="field">
            <span>Search</span>
            <input
              type="search"
              placeholder="Run ID, filename, file_path, response message"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label className="field">
            <span>Environment</span>
            <select
              value={filters.environmentKey ?? ""}
              onChange={(event) => updateFilter("environmentKey", event.target.value)}
            >
              <option value="">All</option>
              <option value="local">Local</option>
              <option value="dev">Dev</option>
              <option value="custom">Custom</option>
            </select>
          </label>

          <label className="field">
            <span>Response status</span>
            <select
              value={filters.responseStatus ?? ""}
              onChange={(event) => updateFilter("responseStatus", event.target.value)}
            >
              <option value="">All</option>
              <option value="1">Success</option>
              <option value="0">Failure</option>
            </select>
          </label>

          <label className="field">
            <span>Response code</span>
            <input
              type="text"
              value={filters.responseCode ?? ""}
              onChange={(event) => updateFilter("responseCode", event.target.value)}
              placeholder="980010"
            />
          </label>

          <label className="field">
            <span>File extension</span>
            <input
              type="text"
              value={filters.fileExtension ?? ""}
              onChange={(event) => updateFilter("fileExtension", event.target.value)}
              placeholder=".pdf"
            />
          </label>

          <label className="field">
            <span>Predicted type</span>
            <input
              type="text"
              value={filters.predDocumentType ?? ""}
              onChange={(event) => updateFilter("predDocumentType", event.target.value)}
              placeholder="pan_card"
            />
          </label>

          <label className="field">
            <span>Exact match</span>
            <select
              value={filters.hasExactMatch ?? ""}
              onChange={(event) => updateFilter("hasExactMatch", event.target.value)}
            >
              <option value="">Any</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>

          <label className="field">
            <span>Probable match</span>
            <select
              value={filters.hasProbableMatch ?? ""}
              onChange={(event) => updateFilter("hasProbableMatch", event.target.value)}
            >
              <option value="">Any</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>

          <label className="field">
            <span>Date from</span>
            <input
              type="date"
              value={filters.dateFrom ?? ""}
              onChange={(event) => updateFilter("dateFrom", event.target.value)}
            />
          </label>

          <label className="field">
            <span>Date to</span>
            <input
              type="date"
              value={filters.dateTo ?? ""}
              onChange={(event) => updateFilter("dateTo", event.target.value)}
            />
          </label>
        </div>
      </section>

      {successMessage ? <p className="callout callout-success">{successMessage}</p> : null}
      {errorMessage ? <p className="callout callout-danger">{errorMessage}</p> : null}

      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Run List</span>
            <h2>{history?.total ?? 0} matching runs</h2>
          </div>
          {loading ? <span className="loading-dot">Refreshing...</span> : null}
        </div>

        {history?.items.length ? (
          <div className="table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th>Run</th>
                  <th>Created</th>
                  <th>File</th>
                  <th>Environment</th>
                  <th>Duration</th>
                  <th>Code</th>
                  <th>Matches</th>
                  <th>Prediction</th>
                  <th>Sensitivity</th>
                  <th>Review</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {history.items.map((item) => (
                  <tr key={item.runId}>
                    <td>
                      <div className="stacked-cell">
                        <strong>{item.runId}</strong>
                        <span>{outcomeLabel(item.derived.outcomeCategory)}</span>
                      </div>
                    </td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <div className="stacked-cell">
                        <strong>{item.request.fileName}</strong>
                        <span>{formatFileSize(item.request.fileSize)}</span>
                      </div>
                    </td>
                    <td>{item.environmentKey}</td>
                    <td>{formatDuration(item.timing.durationMs)}</td>
                    <td>
                      <div className="stacked-cell">
                        <strong>{item.api.responseCode}</strong>
                        <span>{item.api.responseStatus ?? "n/a"}</span>
                      </div>
                    </td>
                    <td>
                      <div className="stacked-cell">
                        <strong>{item.result.exactCount}</strong>
                        <span>{item.result.probableCount} probable</span>
                      </div>
                    </td>
                    <td>{item.raw.predDocumentType || "-"}</td>
                    <td>
                      <StatusPill
                        label={item.raw.predBinaryLabel || "unknown"}
                        tone={outcomeTone(item.derived.outcomeCategory)}
                      />
                    </td>
                    <td>
                      <div className="stacked-cell">
                        <StatusPill
                          label={reviewLabel(item.review.status)}
                          tone={reviewTone(item.review.status)}
                        />
                        <span>{item.review.remark ? truncateRemark(item.review.remark) : "-"}</span>
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="ghost-button"
                        onClick={() => onOpenRun(item.runId)}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <strong>No runs match the current filters.</strong>
            <p>Try broadening the search or run a new upload test first.</p>
          </div>
        )}

        <div className="pagination-row">
          <button
            type="button"
            className="secondary-button"
            disabled={(history?.page ?? 1) <= 1}
            onClick={() => changePage((history?.page ?? 1) - 1)}
          >
            Previous
          </button>
          <span>
            Page {history?.page ?? 1} of {pageCount}
          </span>
          <button
            type="button"
            className="secondary-button"
            disabled={(history?.page ?? 1) >= pageCount}
            onClick={() => changePage((history?.page ?? 1) + 1)}
          >
            Next
          </button>
        </div>
      </section>

      {isClearModalOpen ? (
        <ClearHistoryModal
          password={clearPassword}
          errorMessage={clearErrorMessage}
          isClearing={isClearingHistory}
          onPasswordChange={setClearPassword}
          onCancel={closeClearModal}
          onConfirm={() => void handleClearHistory()}
        />
      ) : null}
    </div>
  );
}
