import { useEffect, useState } from "react";

import type { ReviewStatus, RunRecord } from "../../shared/types";
import { api } from "../lib/api";
import {
  formatDateTime,
  formatDuration,
  formatFileSize,
  formatLabel,
  outcomeLabel,
  outcomeTone,
  reviewLabel,
  reviewTone,
} from "../lib/format";

type RunDetailsViewProps = {
  runId: string;
  hideRawJsonByDefault: boolean;
  onOpenRun: (runId: string) => void;
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-row">
      <dt>{label}</dt>
      <dd>{value || "-"}</dd>
    </div>
  );
}

function getPreviewKind(mimeType: string): "image" | "frame" | "none" {
  if (mimeType.startsWith("image/")) {
    return "image";
  }

  if (
    mimeType === "application/pdf" ||
    mimeType.startsWith("text/")
  ) {
    return "frame";
  }

  return "none";
}

export function RunDetailsView({
  runId,
  hideRawJsonByDefault,
  onOpenRun,
}: RunDetailsViewProps) {
  const [record, setRecord] = useState<RunRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showRawJson, setShowRawJson] = useState(!hideRawJsonByDefault);
  const [showUploadedFile, setShowUploadedFile] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus | null>(null);
  const [reviewRemark, setReviewRemark] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewErrorMessage, setReviewErrorMessage] = useState("");
  const [isSavingReview, setIsSavingReview] = useState(false);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setErrorMessage("");

    api
      .getRun(runId)
      .then((payload) => {
        if (!ignore) {
          setRecord(payload);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setErrorMessage(error instanceof Error ? error.message : "Failed to load this run.");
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
  }, [runId]);

  useEffect(() => {
    setShowRawJson(!hideRawJsonByDefault);
    setShowUploadedFile(false);
    setReviewMessage("");
    setReviewErrorMessage("");
  }, [hideRawJsonByDefault, runId]);

  useEffect(() => {
    setReviewStatus(record?.summary.review.status ?? null);
    setReviewRemark(record?.summary.review.remark ?? "");
  }, [record?.summary.review.remark, record?.summary.review.status, runId]);

  async function handleRerun(): Promise<void> {
    setRerunning(true);
    setErrorMessage("");

    try {
      const rerun = await api.rerun(runId);
      onOpenRun(rerun.summary.runId);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to rerun this record.");
    } finally {
      setRerunning(false);
    }
  }

  async function handleSaveReview(): Promise<void> {
    if (!record || !reviewStatus) {
      return;
    }

    setIsSavingReview(true);
    setReviewMessage("");
    setReviewErrorMessage("");

    try {
      const updatedRecord = await api.saveRunReview(record.summary.runId, {
        status: reviewStatus,
        remark: reviewRemark,
      });
      setRecord(updatedRecord);
      setReviewMessage("Review was saved.");
    } catch (error) {
      setReviewErrorMessage(
        error instanceof Error ? error.message : "Failed to save review.",
      );
    } finally {
      setIsSavingReview(false);
    }
  }

  if (loading) {
    return <p className="callout">Loading run details...</p>;
  }

  if (errorMessage) {
    return <p className="callout callout-danger">{errorMessage}</p>;
  }

  if (!record) {
    return <p className="callout">Select a run from history to inspect it.</p>;
  }

  const summary = record.summary;
  const uploadedFileUrl = api.uploadedFileUrl(summary.runId);
  const uploadedFileDownloadUrl = api.uploadedFileUrl(summary.runId, { download: true });
  const previewKind = getPreviewKind(summary.request.mimeType);
  const curlParts = [
    `curl --location '${summary.baseUrl}${summary.endpointPath}'`,
    `--form 'file=@\"${summary.storage.uploadedFilePath}\"'`,
  ];

  if (summary.request.filePath) {
    curlParts.push(`--form 'file_path=\"${summary.request.filePath}\"'`);
  }

  return (
    <div className="view-stack">
      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Run Detail</span>
            <h2>{summary.request.fileName}</h2>
          </div>
          <span className={`pill pill-${outcomeTone(summary.derived.outcomeCategory)}`}>
            {outcomeLabel(summary.derived.outcomeCategory)}
          </span>
        </div>

        <div className="section-actions">
          <button type="button" className="primary-button" disabled={rerunning} onClick={() => void handleRerun()}>
            {rerunning ? "Rerunning..." : "Rerun stored file"}
          </button>
          <a className="secondary-button text-link-button" href={api.downloadResponseUrl(summary.runId)}>
            Download stored response
          </a>
          <a
            className="secondary-button text-link-button"
            href={uploadedFileUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open uploaded file
          </a>
          <a className="secondary-button text-link-button" href={uploadedFileDownloadUrl}>
            Download uploaded file
          </a>
          {previewKind !== "none" ? (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowUploadedFile((current) => !current)}
            >
              {showUploadedFile ? "Hide uploaded preview" : "Preview uploaded file"}
            </button>
          ) : null}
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
            <dt>Environment</dt>
            <dd>{summary.environmentKey}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{formatDuration(summary.timing.durationMs)}</dd>
          </div>
          <div>
            <dt>File size</dt>
            <dd>{formatFileSize(summary.request.fileSize)}</dd>
          </div>
          <div>
            <dt>MIME type</dt>
            <dd>{summary.request.mimeType}</dd>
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
          <div>
            <dt>Logical file_path</dt>
            <dd>{summary.request.filePath || "-"}</dd>
          </div>
          <div>
            <dt>Stored file</dt>
            <dd>{summary.storage.uploadedFilePath}</dd>
          </div>
          <div>
            <dt>Notes</dt>
            <dd>{summary.request.notes || "-"}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Uploaded File</span>
            <h2>Stored artifact preview</h2>
          </div>
        </div>

        {previewKind === "none" ? (
          <p className="muted-copy">
            Inline preview is not available for <strong>{summary.request.mimeType || "this file type"}</strong>.
            Use <strong>Open uploaded file</strong> to view it in a new tab or <strong>Download uploaded file</strong>
            {" "}to inspect the original artifact.
          </p>
        ) : showUploadedFile ? (
          <div className="file-preview-shell">
            {previewKind === "image" ? (
              <img
                className="file-preview-image"
                src={uploadedFileUrl}
                alt={summary.request.fileName}
              />
            ) : (
              <iframe
                className="file-preview-frame"
                src={uploadedFileUrl}
                title={`Uploaded file preview for ${summary.request.fileName}`}
              />
            )}
          </div>
        ) : (
          <p className="muted-copy">
            This file can be previewed inline. Click <strong>Preview uploaded file</strong> to render the
            original uploaded artifact inside the detail view.
          </p>
        )}
      </section>

      <section className="stagger-grid two-column-grid">
        <article className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Matches</span>
              <h2>Exact and probable data points</h2>
            </div>
          </div>

          <div className="subsection">
            <h3>Exact matches</h3>
            <div className="chip-wrap">
              {summary.result.exactNames.length > 0 ? (
                summary.result.exactNames.map((name) => (
                  <span key={name} className="pill pill-success">
                    {name}
                  </span>
                ))
              ) : (
                <span className="pill pill-neutral">No exact matches</span>
              )}
            </div>
          </div>

          <div className="subsection">
            <h3>Probable matches</h3>
            <div className="chip-wrap">
              {summary.result.probableNames.length > 0 ? (
                summary.result.probableNames.map((name) => (
                  <span key={name} className="pill pill-warning">
                    {name}
                  </span>
                ))
              ) : (
                <span className="pill pill-neutral">No probable matches</span>
              )}
            </div>
          </div>
        </article>

        <article className="panel">
          <div className="section-head">
            <div>
              <span className="eyebrow">Classifier</span>
              <h2>{summary.raw.predDocumentType || "No predicted document type"}</h2>
            </div>
            <span className="pill pill-neutral">
              {summary.raw.predBinaryLabel ? formatLabel(summary.raw.predBinaryLabel) : "No binary label"}
            </span>
          </div>

          <dl className="detail-list">
            <DetailRow label="Predicted type" value={summary.raw.predDocumentType} />
            <DetailRow label="Raw type" value={summary.raw.rawDocumentType} />
            <DetailRow label="Subtype source" value={summary.raw.subtypeSource} />
            <DetailRow label="Head used" value={summary.raw.headUsed ? "true" : "false"} />
            <DetailRow label="Document type score" value={summary.raw.documentTypeScore.toFixed(4)} />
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
              <p className="muted-copy">No top-label score breakdown was returned.</p>
            )}
          </div>
        </article>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Review</span>
            <h2>Evaluate this detection result</h2>
          </div>
          <span className={`pill pill-${reviewTone(summary.review.status)}`}>
            {reviewLabel(summary.review.status)}
          </span>
        </div>

        <div className="review-options">
          {(
            [
              { value: "correct", label: "Correct" },
              { value: "partially_correct", label: "Partially correct" },
              { value: "incorrect", label: "Incorrect" },
            ] as const
          ).map((option) => (
            <label
              key={option.value}
              className={`review-option ${reviewStatus === option.value ? "selected" : ""}`}
            >
              <input
                type="radio"
                name="review-status"
                value={option.value}
                checked={reviewStatus === option.value}
                onChange={() => setReviewStatus(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>

        <label className="field">
          <span>Remark</span>
          <textarea
            rows={4}
            placeholder="Add an optional note about why the result is correct, partial, or incorrect."
            value={reviewRemark}
            onChange={(event) => setReviewRemark(event.target.value)}
          />
        </label>

        <div className="section-actions">
          <button
            type="button"
            className="primary-button"
            disabled={!reviewStatus || isSavingReview}
            onClick={() => void handleSaveReview()}
          >
            {isSavingReview ? "Saving..." : "Save review"}
          </button>
          {summary.review.updatedAt ? (
            <span className="muted-copy">
              Last updated {formatDateTime(summary.review.updatedAt)}
            </span>
          ) : (
            <span className="muted-copy">This run has not been reviewed yet.</span>
          )}
        </div>

        {reviewMessage ? <p className="callout callout-success">{reviewMessage}</p> : null}
        {reviewErrorMessage ? <p className="callout callout-danger">{reviewErrorMessage}</p> : null}
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Replay</span>
            <h2>Copyable cURL summary</h2>
          </div>
        </div>
        <pre className="code-block">{curlParts.join(" \\\n")}</pre>
      </section>

      <section className="panel">
        <div className="section-head">
          <div>
            <span className="eyebrow">Raw Payload</span>
            <h2>Stored upstream artifact</h2>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setShowRawJson((current) => !current)}
          >
            {showRawJson ? "Hide raw JSON" : "Show raw JSON"}
          </button>
        </div>

        {showRawJson ? (
          <pre className="code-block">
            {record.rawResponse
              ? JSON.stringify(record.rawResponse, null, 2)
              : record.rawResponseText || JSON.stringify(record.error, null, 2)}
          </pre>
        ) : (
          <p className="muted-copy">
            Raw payload visibility is currently hidden. Toggle it on when you need envelope-level
            debugging.
          </p>
        )}
      </section>
    </div>
  );
}
