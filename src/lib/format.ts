import type { OutcomeCategory, ReviewStatus } from "../../shared/types";

export function formatDateTime(value: string): string {
  if (!value) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${durationMs} ms`;
  }

  if (durationMs < 60_000) {
    return `${(durationMs / 1000).toFixed(1)} s`;
  }

  return `${(durationMs / 60_000).toFixed(2)} min`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatLabel(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function outcomeTone(outcome: OutcomeCategory): "success" | "warning" | "danger" | "neutral" {
  if (outcome === "success_with_match") {
    return "success";
  }

  if (outcome === "success_no_match") {
    return "neutral";
  }

  if (outcome === "expected_failure") {
    return "warning";
  }

  return "danger";
}

export function outcomeLabel(outcome: OutcomeCategory): string {
  switch (outcome) {
    case "success_with_match":
      return "Success with match";
    case "success_no_match":
      return "Success with no match";
    case "expected_failure":
      return "Expected failure";
    case "transport_failure":
      return "Transport failure";
    case "unexpected_response":
      return "Unexpected response";
    default:
      return "Unknown";
  }
}

export function reviewTone(
  status: ReviewStatus | null,
): "success" | "warning" | "danger" | "neutral" {
  if (status === "correct") {
    return "success";
  }

  if (status === "partially_correct") {
    return "warning";
  }

  if (status === "incorrect") {
    return "danger";
  }

  return "neutral";
}

export function reviewLabel(status: ReviewStatus | null): string {
  if (status === "correct") {
    return "Correct";
  }

  if (status === "partially_correct") {
    return "Partially correct";
  }

  if (status === "incorrect") {
    return "Incorrect";
  }

  return "Not reviewed";
}
