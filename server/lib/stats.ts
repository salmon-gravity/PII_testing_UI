import type { CountStat, RunSummary, StatsResponse, TimelineStat } from "../../shared/types.js";

function increment(map: Map<string, number>, key: string): void {
  const normalizedKey = key.trim() || "Unknown";
  map.set(normalizedKey, (map.get(normalizedKey) ?? 0) + 1);
}

function sortCountStats(map: Map<string, number>, limit = 12): CountStat[] {
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, limit);
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round(total / values.length);
}

function p95(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.ceil(sorted.length * 0.95) - 1;
  return sorted[Math.max(0, index)] ?? 0;
}

function weekStart(dateValue: string): string {
  const date = new Date(dateValue);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - day + 1);
  return date.toISOString().slice(0, 10);
}

function sortTimeline(map: Map<string, number>): TimelineStat[] {
  return [...map.entries()]
    .map(([period, total]) => ({ period, total }))
    .sort((left, right) => left.period.localeCompare(right.period));
}

export function aggregateStats(summaries: RunSummary[]): StatsResponse {
  const byResponseCode = new Map<string, number>();
  const byFileExtension = new Map<string, number>();
  const byEnvironment = new Map<string, number>();
  const topExactMatches = new Map<string, number>();
  const topProbableMatches = new Map<string, number>();
  const topPredictedDocumentTypes = new Map<string, number>();
  const dailyVolume = new Map<string, number>();
  const weeklyVolume = new Map<string, number>();
  const failureTrend = new Map<string, number>();
  const latencies: number[] = [];

  let successCount = 0;
  let failureCount = 0;
  let successWithExactMatchCount = 0;
  let successWithNoMatchCount = 0;

  for (const summary of summaries) {
    increment(byResponseCode, summary.api.responseCode || "Unknown");
    increment(byFileExtension, summary.request.fileExtension || "no_extension");
    increment(byEnvironment, summary.environmentKey);
    increment(dailyVolume, summary.createdAt.slice(0, 10));
    increment(weeklyVolume, weekStart(summary.createdAt));

    if (summary.timing.durationMs > 0) {
      latencies.push(summary.timing.durationMs);
    }

    if (summary.api.responseStatus === 1) {
      successCount += 1;
      if (summary.derived.hasExactMatch || summary.derived.hasProbableMatch) {
        successWithExactMatchCount += 1;
      } else {
        successWithNoMatchCount += 1;
      }
    } else {
      failureCount += 1;
      increment(failureTrend, summary.createdAt.slice(0, 10));
    }

    for (const name of summary.result.exactNames) {
      increment(topExactMatches, name);
    }

    for (const name of summary.result.probableNames) {
      increment(topProbableMatches, name);
    }

    if (summary.raw.predDocumentType) {
      increment(topPredictedDocumentTypes, summary.raw.predDocumentType);
    }
  }

  return {
    totalRuns: summaries.length,
    successCount,
    failureCount,
    successWithExactMatchCount,
    successWithNoMatchCount,
    averageLatencyMs: average(latencies),
    p95LatencyMs: p95(latencies),
    byResponseCode: sortCountStats(byResponseCode),
    byFileExtension: sortCountStats(byFileExtension),
    byEnvironment: sortCountStats(byEnvironment),
    topExactMatches: sortCountStats(topExactMatches),
    topProbableMatches: sortCountStats(topProbableMatches),
    topPredictedDocumentTypes: sortCountStats(topPredictedDocumentTypes),
    dailyVolume: sortTimeline(dailyVolume),
    weeklyVolume: sortTimeline(weeklyVolume),
    failureTrend: sortTimeline(failureTrend),
  };
}
