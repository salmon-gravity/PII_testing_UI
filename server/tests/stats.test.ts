import { describe, expect, it } from "vitest";

import type { RunSummary } from "../../shared/types.js";
import { aggregateStats } from "../lib/stats.js";

function makeSummary(overrides: Partial<RunSummary>): RunSummary {
  return {
    runId: "20260406-120000-ab12",
    createdAt: "2026-04-06T12:00:00.000Z",
    machineTimeZone: "Asia/Calcutta",
    environmentKey: "dev",
    baseUrl: "http://dev.gravity.ind.in:9098",
    endpointPath: "/pii-miner/v1/detect",
    request: {
      fileName: "sample.jpg",
      fileSize: 2000,
      mimeType: "image/jpeg",
      fileExtension: ".jpg",
      filePath: "/uploads/sample.jpg",
      notes: "",
    },
    storage: {
      runDir: "D:/runs/2026/04/06/20260406-120000-ab12",
      uploadedFilePath: "D:/runs/2026/04/06/20260406-120000-ab12/uploaded/sample.jpg",
    },
    timing: {
      startedAt: "2026-04-06T12:00:00.000Z",
      completedAt: "2026-04-06T12:00:02.000Z",
      durationMs: 2000,
    },
    transport: {
      ok: true,
      httpStatus: 200,
      errorMessage: null,
    },
    api: {
      action: "PII Detection",
      responseStatus: 1,
      responseCode: "980000",
      responseMessage: "SUCCESS",
      hasRawResults: true,
      rawEnvelopeAvailable: true,
    },
    result: {
      file: "/uploads/sample.jpg",
      exactIds: [275],
      exactNames: ["PAN Card"],
      probableIds: [],
      probableNames: [],
      exactCount: 1,
      probableCount: 0,
    },
    raw: {
      predBinaryLabel: "sensitive",
      predDocumentType: "pan_card",
      rawDocumentType: "pan_card",
      documentTypeScore: 0.99,
      subtypeSource: "classifier",
      headUsed: true,
      topLabels: [{ label: "pan_card", score: 0.99 }],
    },
    derived: {
      outcomeCategory: "success_with_match",
      isSensitive: true,
      hasExactMatch: true,
      hasProbableMatch: false,
    },
    review: {
      status: null,
      remark: "",
      updatedAt: null,
    },
    ...overrides,
  };
}

describe("aggregateStats", () => {
  it("counts successes, failures, and top buckets", () => {
    const stats = aggregateStats([
      makeSummary({}),
      makeSummary({
        runId: "20260406-130000-cd34",
        createdAt: "2026-04-06T13:00:00.000Z",
        environmentKey: "local",
        api: {
          action: "PII Detection",
          responseStatus: 0,
          responseCode: "980010",
          responseMessage: "Unsupported file",
          hasRawResults: false,
          rawEnvelopeAvailable: true,
        },
        raw: {
          predBinaryLabel: "",
          predDocumentType: "",
          rawDocumentType: "",
          documentTypeScore: 0,
          subtypeSource: "",
          headUsed: false,
          topLabels: [],
        },
        result: {
          file: "/uploads/archive.zip",
          exactIds: [],
          exactNames: [],
          probableIds: [],
          probableNames: [],
          exactCount: 0,
          probableCount: 0,
        },
        derived: {
          outcomeCategory: "expected_failure",
          isSensitive: false,
          hasExactMatch: false,
          hasProbableMatch: false,
        },
      }),
    ]);

    expect(stats.totalRuns).toBe(2);
    expect(stats.successCount).toBe(1);
    expect(stats.failureCount).toBe(1);
    expect(stats.byEnvironment[0]).toEqual({ label: "dev", count: 1 });
    expect(stats.byResponseCode).toEqual(
      expect.arrayContaining([
        { label: "980000", count: 1 },
        { label: "980010", count: 1 },
      ]),
    );
  });
});
