import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import type { RunSummary } from "../../shared/types.js";
import { ensureAppDirectories, getRunDirectory, getStoragePaths, writeJsonFile } from "../lib/paths.js";
import { loadRunRecord, summariesToCsv, updateRunReview } from "../lib/runs.js";

const tempRoots: string[] = [];

async function createTempStorageRoot(): Promise<ReturnType<typeof getStoragePaths>> {
  const root = await mkdtemp(path.join(os.tmpdir(), "pii-miner-review-"));
  tempRoots.push(root);
  const storagePaths = getStoragePaths(root);
  await ensureAppDirectories(storagePaths);
  return storagePaths;
}

function makeSummary(): RunSummary {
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
      runDir: "placeholder",
      uploadedFilePath: "placeholder/uploaded/sample.jpg",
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
  };
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("run review persistence", () => {
  it("backfills missing review data for older summaries", async () => {
    const storagePaths = await createTempStorageRoot();
    const runId = "20260406-120000-ab12";
    const runDir = getRunDirectory(storagePaths, runId);
    const summary = makeSummary();

    summary.storage.runDir = runDir;
    summary.storage.uploadedFilePath = path.join(runDir, "uploaded", "sample.jpg");

    const legacySummary = {
      ...summary,
    } as Omit<RunSummary, "review">;
    delete (legacySummary as Partial<RunSummary>).review;

    await writeJsonFile(path.join(runDir, "summary.json"), legacySummary);
    await writeJsonFile(path.join(runDir, "request.json"), {
      runId,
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
    });

    const record = await loadRunRecord(runId, storagePaths);

    expect(record?.summary.review).toEqual({
      status: null,
      remark: "",
      updatedAt: null,
    });
  });

  it("updates review fields and exports them in csv", async () => {
    const storagePaths = await createTempStorageRoot();
    const runId = "20260406-120000-ab12";
    const runDir = getRunDirectory(storagePaths, runId);
    const summary = makeSummary();

    summary.storage.runDir = runDir;
    summary.storage.uploadedFilePath = path.join(runDir, "uploaded", "sample.jpg");

    await writeJsonFile(path.join(runDir, "summary.json"), summary);
    await writeJsonFile(path.join(runDir, "request.json"), {
      runId,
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
    });

    const updatedRecord = await updateRunReview(
      runId,
      "partially_correct",
      " Needs manual review ",
      storagePaths,
    );

    expect(updatedRecord?.summary.review.status).toBe("partially_correct");
    expect(updatedRecord?.summary.review.remark).toBe("Needs manual review");
    expect(updatedRecord?.summary.review.updatedAt).not.toBeNull();

    const csv = summariesToCsv([updatedRecord!.summary]);
    expect(csv).toContain("reviewStatus");
    expect(csv).toContain("reviewRemark");
    expect(csv).toContain("\"partially_correct\"");
    expect(csv).toContain("\"Needs manual review\"");
  });

  it("returns null when updating review for a missing run", async () => {
    const storagePaths = await createTempStorageRoot();

    const updatedRecord = await updateRunReview(
      "20260406-120000-ab12",
      "correct",
      "",
      storagePaths,
    );

    expect(updatedRecord).toBeNull();
  });
});
