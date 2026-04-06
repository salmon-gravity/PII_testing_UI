import { describe, expect, it } from "vitest";

import type { DetectApiResponse, StoredRequestRecord } from "../../shared/types.js";
import { summarizeRun } from "../lib/runs.js";

function makeRequestRecord(overrides: Partial<StoredRequestRecord> = {}): StoredRequestRecord {
  return {
    runId: "20260406-120000-ab12",
    createdAt: "2026-04-06T12:00:00.000Z",
    machineTimeZone: "Asia/Calcutta",
    environmentKey: "dev",
    baseUrl: "http://dev.gravity.ind.in:9098",
    endpointPath: "/pii-miner/v1/detect",
    detectUrl: "http://dev.gravity.ind.in:9098/pii-miner/v1/detect",
    fileName: "pan-card.jpg",
    fileSize: 1024,
    mimeType: "image/jpeg",
    fileExtension: ".jpg",
    filePath: "/uploads/pan-card.jpg",
    notes: "baseline run",
    ...overrides,
  };
}

describe("summarizeRun", () => {
  it("maps a successful matched response into a success_with_match summary", () => {
    const response: DetectApiResponse = {
      action: "PII Detection",
      responseStatus: 1,
      responseCode: "980000",
      responseMessage: "SUCCESS",
      totalSize: 1,
      totalPages: 1,
      currentPage: 1,
      currentSize: 1,
      lastPage: true,
      results: [
        {
          file: "/uploads/pan-card.jpg",
          data_point_array: [275],
          data_point_name_array: ["PAN Card"],
          probable_data_point_master: ["Aadhaar Card"],
          probable_data_point_master_id: [273],
        },
      ],
      requestLog: null,
      lNodeResponse: [],
      raw_results: {
        file: "/uploads/pan-card.jpg",
        pred_binary_label: "sensitive",
        pred_document_type: "pan_card",
        raw_document_type: "pan_card",
        document_type_score: 0.991,
        subtype_source: "classifier",
        head_used: true,
        head_prediction: {
          label: "pan_card",
          score: 0.991,
          top_labels: [
            { label: "pan_card", score: 0.991 },
            { label: "aadhaar_card", score: 0.121 },
          ],
        },
      },
    };

    const summary = summarizeRun({
      requestBody: makeRequestRecord(),
      runDir: "D:/runs/2026/04/06/20260406-120000-ab12",
      uploadedFilePath: "D:/runs/2026/04/06/20260406-120000-ab12/uploaded/pan-card.jpg",
      startedAt: "2026-04-06T12:00:00.000Z",
      completedAt: "2026-04-06T12:00:03.000Z",
      httpStatus: 200,
      rawResponse: response,
      error: null,
    });

    expect(summary.derived.outcomeCategory).toBe("success_with_match");
    expect(summary.result.exactNames).toEqual(["PAN Card"]);
    expect(summary.result.probableNames).toEqual(["Aadhaar Card"]);
    expect(summary.raw.predDocumentType).toBe("pan_card");
    expect(summary.raw.topLabels).toHaveLength(2);
    expect(summary.timing.durationMs).toBe(3000);
    expect(summary.review).toEqual({
      status: null,
      remark: "",
      updatedAt: null,
    });
  });

  it("categorizes transport failures without raw response payloads", () => {
    const summary = summarizeRun({
      requestBody: makeRequestRecord(),
      runDir: "D:/runs/2026/04/06/20260406-120000-ab12",
      uploadedFilePath: "D:/runs/2026/04/06/20260406-120000-ab12/uploaded/pan-card.jpg",
      startedAt: "2026-04-06T12:00:00.000Z",
      completedAt: "2026-04-06T12:00:10.000Z",
      httpStatus: null,
      rawResponse: null,
      error: {
        kind: "transport",
        message: "connect ECONNREFUSED",
      },
    });

    expect(summary.derived.outcomeCategory).toBe("transport_failure");
    expect(summary.api.responseCode).toBe("TRANSPORT_ERROR");
    expect(summary.transport.ok).toBe(false);
  });
});
