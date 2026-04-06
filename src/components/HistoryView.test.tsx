import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryView } from "./HistoryView";
import { api } from "../lib/api";

vi.mock("../lib/api", () => ({
  api: {
    getHistory: vi.fn(),
    clearHistory: vi.fn(),
    exportHistoryUrl: vi.fn(() => "#"),
  },
}));

const mockedApi = vi.mocked(api);

describe("HistoryView", () => {
  beforeEach(() => {
    mockedApi.getHistory.mockReset();
    mockedApi.clearHistory.mockReset();
    mockedApi.exportHistoryUrl.mockReset();
    mockedApi.exportHistoryUrl.mockReturnValue("#");
    mockedApi.getHistory.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 12,
    });
  });

  it("opens a password modal for clear history and blocks empty submission", async () => {
    render(
      <HistoryView
        onOpenRun={() => {
          return;
        }}
      />,
    );

    await screen.findByText("0 matching runs");
    fireEvent.click(screen.getByRole("button", { name: "Clear history" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear permanently" })).toBeDisabled();
  });

  it("shows an incorrect-password error and refreshes after a successful clear", async () => {
    mockedApi.clearHistory
      .mockRejectedValueOnce(new Error("Incorrect password."))
      .mockResolvedValueOnce({ ok: true, clearedRunCount: 3 });

    render(
      <HistoryView
        onOpenRun={() => {
          return;
        }}
      />,
    );

    await screen.findByText("0 matching runs");
    fireEvent.click(screen.getByRole("button", { name: "Clear history" }));

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear permanently" }));

    expect(await screen.findByText("Incorrect password.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Gravity" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear permanently" }));

    expect(await screen.findByText("Cleared 3 history records.")).toBeInTheDocument();
    await waitFor(() => expect(mockedApi.getHistory).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows review status and remark preview in the history table", async () => {
    mockedApi.getHistory.mockResolvedValueOnce({
      items: [
        {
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
            runDir: "run-dir",
            uploadedFilePath: "run-dir/uploaded/sample.jpg",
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
            topLabels: [],
          },
          derived: {
            outcomeCategory: "success_with_match",
            isSensitive: true,
            hasExactMatch: true,
            hasProbableMatch: false,
          },
          review: {
            status: "partially_correct",
            remark: "Looks correct overall but missed one probable result in the footer.",
            updatedAt: "2026-04-06T13:00:00.000Z",
          },
        },
      ],
      total: 1,
      page: 1,
      pageSize: 12,
    });

    render(
      <HistoryView
        onOpenRun={() => {
          return;
        }}
      />,
    );

    expect(await screen.findByText("Partially correct")).toBeInTheDocument();
    expect(
      screen.getByText("Looks correct overall but missed one probable result in the footer."),
    ).toBeInTheDocument();
  });
});
