import { useEffect, useState } from "react";

import type { ReviewStatus, RunRecord, RunSummary } from "../../shared/types";
import { api } from "../lib/api";
import { formatDateTime, reviewLabel, reviewTone } from "../lib/format";

type ReviewPanelProps = {
  runId: string;
  review: RunSummary["review"];
  onSaved: (updatedRecord: RunRecord) => void;
};

const REVIEW_OPTIONS = [
  { value: "correct", label: "Correct" },
  { value: "partially_correct", label: "Partially correct" },
  { value: "incorrect", label: "Incorrect" },
] as const;

export function ReviewPanel({ runId, review, onSaved }: ReviewPanelProps) {
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus | null>(null);
  const [reviewRemark, setReviewRemark] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewErrorMessage, setReviewErrorMessage] = useState("");
  const [isSavingReview, setIsSavingReview] = useState(false);

  useEffect(() => {
    setReviewStatus(review.status ?? null);
    setReviewRemark(review.remark ?? "");
  }, [review.remark, review.status, runId]);

  useEffect(() => {
    setReviewMessage("");
    setReviewErrorMessage("");
  }, [runId]);

  async function handleSaveReview(): Promise<void> {
    if (!reviewStatus) {
      return;
    }

    setIsSavingReview(true);
    setReviewMessage("");
    setReviewErrorMessage("");

    try {
      const updatedRecord = await api.saveRunReview(runId, {
        status: reviewStatus,
        remark: reviewRemark,
      });
      setReviewStatus(updatedRecord.summary.review.status);
      setReviewRemark(updatedRecord.summary.review.remark);
      onSaved(updatedRecord);
      setReviewMessage("Review was saved.");
    } catch (error) {
      setReviewErrorMessage(
        error instanceof Error ? error.message : "Failed to save review.",
      );
    } finally {
      setIsSavingReview(false);
    }
  }

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">Review</span>
          <h2>Evaluate this detection result</h2>
        </div>
        <span className={`pill pill-${reviewTone(review.status)}`}>
          {reviewLabel(review.status)}
        </span>
      </div>

      <div className="review-options">
        {REVIEW_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`review-option ${reviewStatus === option.value ? "selected" : ""}`}
          >
            <input
              type="radio"
              name={`review-status-${runId}`}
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
        {review.updatedAt ? (
          <span className="muted-copy">
            Last updated {formatDateTime(review.updatedAt)}
          </span>
        ) : (
          <span className="muted-copy">This run has not been reviewed yet.</span>
        )}
      </div>

      {reviewMessage ? <p className="callout callout-success">{reviewMessage}</p> : null}
      {reviewErrorMessage ? <p className="callout callout-danger">{reviewErrorMessage}</p> : null}
    </section>
  );
}
