import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AppSettings, RunRecord } from "../../shared/types";
import { api } from "../lib/api";
import { RunTester } from "./RunTester";

vi.mock("../lib/api", () => ({
  api: {
    detect: vi.fn(),
    saveRunReview: vi.fn(),
    downloadResponseUrl: vi.fn(() => "#"),
  },
}));

const mockedApi = vi.mocked(api);

const settings: AppSettings = {
  endpoints: {
    local: "http://localhost:8001",
    dev: "http://dev.gravity.ind.in:9098",
    custom: "",
  },
  retentionDays: null,
  maxStoredFileSizeWarningMb: 50,
  exportFormat: "json",
  hideRawJsonByDefault: false,
};

function makeRunRecord(overrides?: Partial<RunRecord["summary"]>): RunRecord {
  const summary = {
    runId: "20260407-120000-ab12",
    createdAt: "2026-04-07T12:00:00.000Z",
    machineTimeZone: "Asia/Calcutta",
    environmentKey: "dev",
    baseUrl: "http://dev.gravity.ind.in:9098",
    endpointPath: "/pii-miner/v1/detect",
    request: {
      fileName: "sample.jpg",
      fileSize: 2048,
      mimeType: "image/jpeg",
      fileExtension: ".jpg",
      filePath: "/uploads/sample.jpg",
      notes: "",
    },
    storage: {
      runDir: "D:/runs/2026/04/07/20260407-120000-ab12",
      uploadedFilePath: "D:/runs/2026/04/07/20260407-120000-ab12/uploaded/sample.jpg",
    },
    timing: {
      startedAt: "2026-04-07T12:00:00.000Z",
      completedAt: "2026-04-07T12:00:02.000Z",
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
  } satisfies RunRecord["summary"];

  return {
    summary,
    requestBody: {
      runId: summary.runId,
      createdAt: summary.createdAt,
      machineTimeZone: summary.machineTimeZone,
      environmentKey: summary.environmentKey,
      baseUrl: summary.baseUrl,
      endpointPath: summary.endpointPath,
      detectUrl: `${summary.baseUrl}${summary.endpointPath}`,
      fileName: summary.request.fileName,
      fileSize: summary.request.fileSize,
      mimeType: summary.request.mimeType,
      fileExtension: summary.request.fileExtension,
      filePath: summary.request.filePath,
      notes: summary.request.notes,
    },
    rawResponse: null,
    rawResponseText: null,
    error: null,
  };
}

describe("RunTester", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockedApi.detect.mockReset();
    mockedApi.saveRunReview.mockReset();
    mockedApi.downloadResponseUrl.mockReset();
    mockedApi.downloadResponseUrl.mockReturnValue("#");
  });

  function getFileInput(): HTMLInputElement {
    const input = document.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) {
      throw new Error("Expected a file input to be rendered.");
    }

    return input;
  }

  it("shows a validation error when the user submits without selecting a file", async () => {
    render(
      <RunTester
        settings={settings}
        onOpenRun={() => {
          return;
        }}
        onOpenSettings={() => {
          return;
        }}
      />,
    );

    expect(screen.queryByText("Evaluate this detection result")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send test" }));

    expect(await screen.findByText("Choose a file before sending a test run.")).toBeInTheDocument();
  });

  it("shows the review panel on completed runs and saves a review from the Run Test screen", async () => {
    const initialRecord = makeRunRecord();
    const updatedRecord = makeRunRecord({
      review: {
        status: "correct",
        remark: "Matches the expected document type.",
        updatedAt: "2026-04-07T13:00:00.000Z",
      },
    });

    mockedApi.detect.mockResolvedValue(initialRecord);
    mockedApi.saveRunReview.mockResolvedValue(updatedRecord);

    render(
      <RunTester
        settings={settings}
        onOpenRun={() => {
          return;
        }}
        onOpenSettings={() => {
          return;
        }}
      />,
    );

    fireEvent.change(getFileInput(), {
      target: {
        files: [new File(["sample"], "sample.jpg", { type: "image/jpeg" })],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send test" }));

    expect(await screen.findByText("Evaluate this detection result")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save review" })).toBeDisabled();

    fireEvent.click(screen.getByLabelText("Correct"));
    fireEvent.change(screen.getByLabelText("Remark"), {
      target: { value: "Matches the expected document type." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save review" }));

    expect(await screen.findByText("Review was saved.")).toBeInTheDocument();
    expect(mockedApi.saveRunReview).toHaveBeenCalledWith("20260407-120000-ab12", {
      status: "correct",
      remark: "Matches the expected document type.",
    });
    expect(screen.getByDisplayValue("Matches the expected document type.")).toBeInTheDocument();
  });

  it("shows the review panel even for expected failure runs", async () => {
    mockedApi.detect.mockResolvedValue(
      makeRunRecord({
        api: {
          action: "PII Detection",
          responseStatus: 0,
          responseCode: "980010",
          responseMessage: "Unsupported file type.",
          hasRawResults: false,
          rawEnvelopeAvailable: true,
        },
        derived: {
          outcomeCategory: "expected_failure",
          isSensitive: false,
          hasExactMatch: false,
          hasProbableMatch: false,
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
          file: "sample.bin",
          exactIds: [],
          exactNames: [],
          probableIds: [],
          probableNames: [],
          exactCount: 0,
          probableCount: 0,
        },
      }),
    );

    render(
      <RunTester
        settings={settings}
        onOpenRun={() => {
          return;
        }}
        onOpenSettings={() => {
          return;
        }}
      />,
    );

    fireEvent.change(getFileInput(), {
      target: {
        files: [new File(["sample"], "sample.bin", { type: "application/octet-stream" })],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send test" }));

    expect(await screen.findByText("Evaluate this detection result")).toBeInTheDocument();
    expect(screen.getByText("Expected failure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save review" })).toBeDisabled();
  });
});
