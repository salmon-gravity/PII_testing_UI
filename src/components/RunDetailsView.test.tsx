import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RunRecord } from "../../shared/types";
import { RunDetailsView } from "./RunDetailsView";
import { api } from "../lib/api";

vi.mock("../lib/api", () => ({
  api: {
    getRun: vi.fn(),
    rerun: vi.fn(),
    saveRunReview: vi.fn(),
    uploadedFileUrl: vi.fn(() => "#"),
    downloadResponseUrl: vi.fn(() => "#"),
  },
}));

const mockedApi = vi.mocked(api);

function makeRunRecord(): RunRecord {
  return {
    summary: {
      runId: "20260406-120000-ab12",
      createdAt: "2026-04-06T12:00:00.000Z",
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
    },
    requestBody: {
      runId: "20260406-120000-ab12",
      createdAt: "2026-04-06T12:00:00.000Z",
      machineTimeZone: "Asia/Calcutta",
      environmentKey: "dev",
      baseUrl: "http://dev.gravity.ind.in:9098",
      endpointPath: "/pii-miner/v1/detect",
      detectUrl: "http://dev.gravity.ind.in:9098/pii-miner/v1/detect",
      fileName: "sample.jpg",
      fileSize: 2048,
      mimeType: "image/jpeg",
      fileExtension: ".jpg",
      filePath: "/uploads/sample.jpg",
      notes: "",
    },
    rawResponse: null,
    rawResponseText: null,
    error: null,
  };
}

describe("RunDetailsView", () => {
  beforeEach(() => {
    mockedApi.getRun.mockReset();
    mockedApi.rerun.mockReset();
    mockedApi.saveRunReview.mockReset();
    mockedApi.uploadedFileUrl.mockReset();
    mockedApi.downloadResponseUrl.mockReset();
    mockedApi.uploadedFileUrl.mockReturnValue("#");
    mockedApi.downloadResponseUrl.mockReturnValue("#");
  });

  it("disables saving until a review status is selected", async () => {
    mockedApi.getRun.mockResolvedValue(makeRunRecord());

    render(
      <RunDetailsView
        runId="20260406-120000-ab12"
        hideRawJsonByDefault={false}
        onOpenRun={() => {
          return;
        }}
      />,
    );

    await screen.findByText("Evaluate this detection result");
    expect(screen.getByRole("button", { name: "Save review" })).toBeDisabled();
  });

  it("saves an updated review and shows confirmation", async () => {
    const initialRecord = makeRunRecord();
    const updatedRecord: RunRecord = {
      ...initialRecord,
      summary: {
        ...initialRecord.summary,
        review: {
          status: "incorrect",
          remark: "Wrong classification",
          updatedAt: "2026-04-06T13:00:00.000Z",
        },
      },
    };

    mockedApi.getRun.mockResolvedValue(initialRecord);
    mockedApi.saveRunReview.mockResolvedValue(updatedRecord);

    render(
      <RunDetailsView
        runId="20260406-120000-ab12"
        hideRawJsonByDefault={false}
        onOpenRun={() => {
          return;
        }}
      />,
    );

    await screen.findByText("Evaluate this detection result");
    fireEvent.click(screen.getByRole("radio", { name: "Incorrect" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save review" })).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Remark"), {
      target: { value: "Wrong classification" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save review" }));

    expect(await screen.findByText("Review was saved.")).toBeInTheDocument();
    expect(mockedApi.saveRunReview).toHaveBeenCalledWith("20260406-120000-ab12", {
      status: "incorrect",
      remark: "Wrong classification",
    });
    expect(screen.getByDisplayValue("Wrong classification")).toBeInTheDocument();
    expect(
      screen.getByText((_, element) =>
        element?.textContent === "Last updated Apr 6, 2026, 6:30 PM",
      ),
    ).toBeInTheDocument();
  });
});
