import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type {
  AppSettings,
  DetectApiResponse,
  EnvironmentKey,
  HistoryQuery,
  HistoryResponse,
  ReviewStatus,
  RunRecord,
  RunSummary,
  StoredRequestRecord,
} from "../../shared/types.js";
import {
  DETECT_ENDPOINT_PATH,
  buildRunId,
  ensureAppDirectories,
  fileExists,
  getFileExtension,
  getRunDirectory,
  getStoragePaths,
  listSummaryFiles,
  readJsonFile,
  resolveBaseUrl,
  resolveDetectUrl,
  sanitizeFileName,
  writeJsonFile,
  writeTextFile,
} from "./paths.js";

type ExecuteRunOptions = {
  settings: AppSettings;
  environmentKey: EnvironmentKey;
  customBaseUrl?: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileBuffer: Buffer;
  filePath?: string;
  notes?: string;
};

type RerunOverrides = {
  environmentKey?: EnvironmentKey;
  customBaseUrl?: string;
  filePath?: string;
  notes?: string;
};

type RunError = RunRecord["error"];

const DEFAULT_FETCH_TIMEOUT_MS = 120_000;
export const CLEAR_HISTORY_PASSWORD = "Gravity";
export const REVIEW_STATUSES = ["correct", "partially_correct", "incorrect"] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDetectApiResponse(value: unknown): value is DetectApiResponse {
  return (
    isObject(value) &&
    typeof value.action === "string" &&
    typeof value.responseStatus === "number" &&
    typeof value.responseCode === "string" &&
    typeof value.responseMessage === "string" &&
    Array.isArray(value.results)
  );
}

function coerceStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function coerceNumberArray(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === "number") : [];
}

function serializeUnknownError(error: unknown): Record<string, string> {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack ?? "",
    };
  }

  return { name: "Error", message: String(error), stack: "" };
}

function getDefaultReview(): RunSummary["review"] {
  return {
    status: null,
    remark: "",
    updatedAt: null,
  };
}

export function isReviewStatus(value: string): value is ReviewStatus {
  return REVIEW_STATUSES.includes(value as ReviewStatus);
}

export function normalizeRunSummary(summary: RunSummary): RunSummary {
  const review = summary.review;

  return {
    ...summary,
    review: {
      status:
        review && typeof review.status === "string" && isReviewStatus(review.status)
          ? review.status
          : null,
      remark: typeof review?.remark === "string" ? review.remark : "",
      updatedAt:
        review && typeof review.updatedAt === "string" && review.updatedAt
          ? review.updatedAt
          : null,
    },
  };
}

function buildRequestRecord(
  runId: string,
  createdAt: string,
  environmentKey: EnvironmentKey,
  baseUrl: string,
  detectUrl: string,
  fileName: string,
  fileSize: number,
  mimeType: string,
  filePath: string,
  notes: string,
): StoredRequestRecord {
  return {
    runId,
    createdAt,
    machineTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    environmentKey,
    baseUrl,
    endpointPath: DETECT_ENDPOINT_PATH,
    detectUrl,
    fileName,
    fileSize,
    mimeType,
    fileExtension: getFileExtension(fileName),
    filePath,
    notes,
  };
}

export function summarizeRun(input: {
  requestBody: StoredRequestRecord;
  runDir: string;
  uploadedFilePath: string;
  startedAt: string;
  completedAt: string;
  httpStatus: number | null;
  rawResponse: DetectApiResponse | null;
  error: RunError;
}): RunSummary {
  const resultItem = input.rawResponse?.results?.[0];
  const exactIds = coerceNumberArray(resultItem?.data_point_array);
  const exactNames = coerceStringArray(resultItem?.data_point_name_array);
  const probableIds = coerceNumberArray(resultItem?.probable_data_point_master_id);
  const probableNames = coerceStringArray(resultItem?.probable_data_point_master);
  const topLabels = Array.isArray(input.rawResponse?.raw_results?.head_prediction?.top_labels)
    ? input.rawResponse.raw_results.head_prediction.top_labels.filter(
        (label): label is { label: string; score: number } =>
          isObject(label) && typeof label.label === "string" && typeof label.score === "number",
      )
    : [];

  let outcomeCategory: RunSummary["derived"]["outcomeCategory"];
  if (input.error?.kind === "transport") {
    outcomeCategory = "transport_failure";
  } else if (input.error?.kind === "unexpected_response") {
    outcomeCategory = "unexpected_response";
  } else if (input.rawResponse?.responseStatus === 1) {
    outcomeCategory =
      exactIds.length > 0 || probableIds.length > 0 ? "success_with_match" : "success_no_match";
  } else {
    outcomeCategory = "expected_failure";
  }

  const rawResults = input.rawResponse?.raw_results;

  return {
    runId: input.requestBody.runId,
    createdAt: input.requestBody.createdAt,
    machineTimeZone: input.requestBody.machineTimeZone,
    environmentKey: input.requestBody.environmentKey,
    baseUrl: input.requestBody.baseUrl,
    endpointPath: input.requestBody.endpointPath,
    request: {
      fileName: input.requestBody.fileName,
      fileSize: input.requestBody.fileSize,
      mimeType: input.requestBody.mimeType,
      fileExtension: input.requestBody.fileExtension,
      filePath: input.requestBody.filePath,
      notes: input.requestBody.notes,
    },
    storage: {
      runDir: input.runDir,
      uploadedFilePath: input.uploadedFilePath,
    },
    timing: {
      startedAt: input.startedAt,
      completedAt: input.completedAt,
      durationMs:
        Math.max(0, new Date(input.completedAt).getTime() - new Date(input.startedAt).getTime()) ||
        0,
    },
    transport: {
      ok: input.error?.kind !== "transport",
      httpStatus: input.httpStatus,
      errorMessage: input.error?.kind === "transport" ? input.error.message : null,
    },
    api: {
      action: input.rawResponse?.action ?? "PII Detection",
      responseStatus: input.rawResponse?.responseStatus ?? null,
      responseCode:
        input.rawResponse?.responseCode ??
        (input.error?.kind === "transport"
          ? "TRANSPORT_ERROR"
          : input.error?.kind === "unexpected_response"
            ? "INVALID_UPSTREAM_RESPONSE"
            : "UNKNOWN_RESPONSE"),
      responseMessage:
        input.rawResponse?.responseMessage ??
        input.error?.message ??
        "No response message was returned.",
      hasRawResults: Boolean(input.rawResponse?.raw_results),
      rawEnvelopeAvailable: Boolean(input.rawResponse),
    },
    result: {
      file:
        typeof resultItem?.file === "string" && resultItem.file
          ? resultItem.file
          : input.requestBody.filePath || input.requestBody.fileName,
      exactIds,
      exactNames,
      probableIds,
      probableNames,
      exactCount: exactIds.length,
      probableCount: probableIds.length,
    },
    raw: {
      predBinaryLabel: rawResults?.pred_binary_label ?? "",
      predDocumentType: rawResults?.pred_document_type ?? "",
      rawDocumentType: rawResults?.raw_document_type ?? "",
      documentTypeScore: rawResults?.document_type_score ?? 0,
      subtypeSource: rawResults?.subtype_source ?? "",
      headUsed: rawResults?.head_used ?? false,
      topLabels,
    },
    derived: {
      outcomeCategory,
      isSensitive:
        rawResults?.pred_binary_label === "sensitive" ||
        exactIds.length > 0 ||
        probableIds.length > 0,
      hasExactMatch: exactIds.length > 0,
      hasProbableMatch: probableIds.length > 0,
    },
    review: getDefaultReview(),
  };
}

async function saveRequestArtifacts(input: {
  runDir: string;
  safeFileName: string;
  fileBuffer: Buffer;
  requestBody: StoredRequestRecord;
}): Promise<string> {
  const uploadedDirectory = path.join(input.runDir, "uploaded");
  await mkdir(uploadedDirectory, { recursive: true });

  const uploadedFilePath = path.join(uploadedDirectory, input.safeFileName);
  await writeFile(uploadedFilePath, input.fileBuffer);
  await writeJsonFile(path.join(input.runDir, "request.json"), input.requestBody);
  return uploadedFilePath;
}

async function writeErrorArtifact(runDir: string, error: RunError): Promise<void> {
  if (!error) {
    return;
  }

  await writeJsonFile(path.join(runDir, "error.json"), error);
}

export async function executeDetectRun(options: ExecuteRunOptions): Promise<RunRecord> {
  const storagePaths = getStoragePaths();
  await ensureAppDirectories(storagePaths);

  const createdAt = new Date();
  const runId = buildRunId(createdAt);
  const runDir = getRunDirectory(storagePaths, runId);
  const safeFileName = sanitizeFileName(options.fileName);
  const baseUrl = resolveBaseUrl(options.settings, options.environmentKey, options.customBaseUrl);
  const detectUrl = resolveDetectUrl(baseUrl);
  const requestBody = buildRequestRecord(
    runId,
    createdAt.toISOString(),
    options.environmentKey,
    baseUrl,
    detectUrl,
    safeFileName,
    options.fileSize,
    options.mimeType || "application/octet-stream",
    options.filePath?.trim() ?? "",
    options.notes?.trim() ?? "",
  );

  const uploadedFilePath = await saveRequestArtifacts({
    runDir,
    safeFileName,
    fileBuffer: options.fileBuffer,
    requestBody,
  });

  let rawResponse: DetectApiResponse | null = null;
  let rawResponseText: string | null = null;
  let httpStatus: number | null = null;
  let error: RunError = null;
  const startedAt = new Date().toISOString();

  try {
    const formData = new FormData();
    formData.append(
      "file",
      new Blob([options.fileBuffer], {
        type: options.mimeType || "application/octet-stream",
      }),
      safeFileName,
    );

    if (options.filePath?.trim()) {
      formData.append("file_path", options.filePath.trim());
    }

    const response = await fetch(detectUrl, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS),
    });

    httpStatus = response.status;
    const responseText = await response.text();

    if (!responseText.trim()) {
      error = {
        kind: "unexpected_response",
        message: "Upstream response body was empty.",
        details: { httpStatus },
      };
      await writeErrorArtifact(runDir, error);
    } else {
      try {
        const parsed = JSON.parse(responseText);
        if (isDetectApiResponse(parsed)) {
          rawResponse = parsed;
          await writeJsonFile(path.join(runDir, "response.json"), parsed);
        } else {
          rawResponseText = responseText;
          error = {
            kind: "unexpected_response",
            message: "Upstream JSON did not match the expected detect response contract.",
            details: parsed,
          };
          await writeTextFile(path.join(runDir, "response.raw.txt"), responseText);
          await writeErrorArtifact(runDir, error);
        }
      } catch {
        rawResponseText = responseText;
        error = {
          kind: "unexpected_response",
          message: "Upstream returned non-JSON content.",
          details: {
            httpStatus,
            preview: responseText.slice(0, 500),
          },
        };
        await writeTextFile(path.join(runDir, "response.raw.txt"), responseText);
        await writeErrorArtifact(runDir, error);
      }
    }
  } catch (caughtError) {
    error = {
      kind: "transport",
      message:
        caughtError instanceof Error ? caughtError.message : "The upstream request failed.",
      details: serializeUnknownError(caughtError),
    };
    await writeErrorArtifact(runDir, error);
  }

  const completedAt = new Date().toISOString();
  const summary = summarizeRun({
    requestBody,
    runDir,
    uploadedFilePath,
    startedAt,
    completedAt,
    httpStatus,
    rawResponse,
    error,
  });
  await writeJsonFile(path.join(runDir, "summary.json"), summary);

  return {
    summary,
    requestBody,
    rawResponse,
    rawResponseText,
    error,
  };
}

export async function loadRunRecord(
  runId: string,
  storagePaths = getStoragePaths(),
): Promise<RunRecord | null> {
  const runDir = getRunDirectory(storagePaths, runId);
  const storedSummary = await readJsonFile<RunSummary>(path.join(runDir, "summary.json"));
  if (!storedSummary) {
    return null;
  }

  const summary = normalizeRunSummary(storedSummary);

  const requestBody =
    (await readJsonFile<StoredRequestRecord>(path.join(runDir, "request.json"))) ??
    buildRequestRecord(
      summary.runId,
      summary.createdAt,
      summary.environmentKey,
      summary.baseUrl,
      `${summary.baseUrl}${summary.endpointPath}`,
      summary.request.fileName,
      summary.request.fileSize,
      summary.request.mimeType,
      summary.request.filePath,
      summary.request.notes,
    );

  const rawResponse =
    (await readJsonFile<DetectApiResponse>(path.join(runDir, "response.json"))) ?? null;
  const rawResponseText = (await fileExists(path.join(runDir, "response.raw.txt")))
    ? await readFile(path.join(runDir, "response.raw.txt"), "utf8")
    : null;
  const error = (await readJsonFile<RunRecord["error"]>(path.join(runDir, "error.json"))) ?? null;

  return {
    summary,
    requestBody,
    rawResponse,
    rawResponseText,
    error,
  };
}

export async function loadAllSummaries(
  storagePaths = getStoragePaths(),
): Promise<RunSummary[]> {
  await ensureAppDirectories(storagePaths);
  const summaryPaths = await listSummaryFiles(storagePaths.runsDir);
  const summaries = await Promise.all(summaryPaths.map((summaryPath) => readJsonFile<RunSummary>(summaryPath)));
  return summaries
    .filter((summary): summary is RunSummary => Boolean(summary))
    .map((summary) => normalizeRunSummary(summary));
}

export function isClearHistoryPasswordValid(password: string): boolean {
  return password === CLEAR_HISTORY_PASSWORD;
}

function assertStoragePathWithinRoot(storagePaths: ReturnType<typeof getStoragePaths>): void {
  const resolvedRoot = path.resolve(storagePaths.root);
  const resolvedRunsDir = path.resolve(storagePaths.runsDir);

  if (
    resolvedRunsDir !== resolvedRoot &&
    !resolvedRunsDir.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    throw new Error("Refusing to clear history outside the configured storage root.");
  }
}

export async function clearStoredHistory(
  storagePaths = getStoragePaths(),
): Promise<number> {
  await ensureAppDirectories(storagePaths);
  assertStoragePathWithinRoot(storagePaths);

  const summaryFiles = await listSummaryFiles(storagePaths.runsDir);
  const statsCacheFile = path.join(storagePaths.statsDir, "cache.json");

  await rm(storagePaths.runsDir, { recursive: true, force: true });
  await mkdir(storagePaths.runsDir, { recursive: true });

  if (await fileExists(statsCacheFile)) {
    await rm(statsCacheFile, { force: true });
  }

  return summaryFiles.length;
}

export async function updateRunReview(
  runId: string,
  status: ReviewStatus,
  remark: string,
  storagePaths = getStoragePaths(),
): Promise<RunRecord | null> {
  const runDir = getRunDirectory(storagePaths, runId);
  const existingRecord = await loadRunRecord(runId, storagePaths);

  if (!existingRecord) {
    return null;
  }

  const updatedSummary = normalizeRunSummary({
    ...existingRecord.summary,
    review: {
      status,
      remark: remark.trim(),
      updatedAt: new Date().toISOString(),
    },
  });

  await writeJsonFile(path.join(runDir, "summary.json"), updatedSummary);

  return {
    ...existingRecord,
    summary: updatedSummary,
  };
}

function parseBooleanInput(value?: string): boolean | null {
  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  return null;
}

function toComparableDate(dateValue: string): number {
  const time = new Date(dateValue).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function filterSummaries(
  summaries: RunSummary[],
  query: HistoryQuery,
): RunSummary[] {
  const search = query.search?.trim().toLowerCase();
  const dateFrom = query.dateFrom ? new Date(query.dateFrom).getTime() : null;
  const dateTo = query.dateTo ? new Date(`${query.dateTo}T23:59:59.999Z`).getTime() : null;
  const exactMatchFilter = parseBooleanInput(query.hasExactMatch);
  const probableMatchFilter = parseBooleanInput(query.hasProbableMatch);
  const responseStatusFilter =
    query.responseStatus == null || query.responseStatus === ""
      ? null
      : Number(query.responseStatus);

  return summaries.filter((summary) => {
    const createdAt = new Date(summary.createdAt).getTime();
    if (dateFrom != null && createdAt < dateFrom) {
      return false;
    }

    if (dateTo != null && createdAt > dateTo) {
      return false;
    }

    if (query.environmentKey && summary.environmentKey !== query.environmentKey) {
      return false;
    }

    if (
      responseStatusFilter != null &&
      summary.api.responseStatus !== responseStatusFilter
    ) {
      return false;
    }

    if (query.responseCode && summary.api.responseCode !== query.responseCode) {
      return false;
    }

    if (
      query.fileExtension &&
      summary.request.fileExtension.toLowerCase() !== query.fileExtension.toLowerCase()
    ) {
      return false;
    }

    if (
      query.predBinaryLabel &&
      summary.raw.predBinaryLabel.toLowerCase() !== query.predBinaryLabel.toLowerCase()
    ) {
      return false;
    }

    if (
      query.predDocumentType &&
      !summary.raw.predDocumentType
        .toLowerCase()
        .includes(query.predDocumentType.toLowerCase())
    ) {
      return false;
    }

    if (query.outcomeCategory && summary.derived.outcomeCategory !== query.outcomeCategory) {
      return false;
    }

    if (exactMatchFilter != null && summary.derived.hasExactMatch !== exactMatchFilter) {
      return false;
    }

    if (
      probableMatchFilter != null &&
      summary.derived.hasProbableMatch !== probableMatchFilter
    ) {
      return false;
    }

    if (!search) {
      return true;
    }

    return [
      summary.runId,
      summary.request.fileName,
      summary.request.filePath,
      summary.api.responseMessage,
      summary.raw.predDocumentType,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search);
  });
}

export function sortSummaries(
  summaries: RunSummary[],
  query: HistoryQuery,
): RunSummary[] {
  const sortBy = query.sortBy ?? "createdAt";
  const sortDirection = query.sortDirection ?? "desc";

  return [...summaries].sort((left, right) => {
    let comparison = 0;

    if (sortBy === "durationMs") {
      comparison = left.timing.durationMs - right.timing.durationMs;
    } else if (sortBy === "fileName") {
      comparison = left.request.fileName.localeCompare(right.request.fileName);
    } else if (sortBy === "responseCode") {
      comparison = left.api.responseCode.localeCompare(right.api.responseCode);
    } else {
      comparison = toComparableDate(left.createdAt) - toComparableDate(right.createdAt);
    }

    return sortDirection === "asc" ? comparison : comparison * -1;
  });
}

export async function listHistory(query: HistoryQuery): Promise<HistoryResponse> {
  const allSummaries = await loadAllSummaries();
  const filtered = sortSummaries(filterSummaries(allSummaries, query), query);
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    pageSize,
  };
}

export async function rerunStoredRun(
  runId: string,
  settings: AppSettings,
  overrides: RerunOverrides = {},
): Promise<RunRecord> {
  const existingRun = await loadRunRecord(runId);
  if (!existingRun) {
    throw new Error(`Run not found: ${runId}`);
  }

  const buffer = await readFile(existingRun.summary.storage.uploadedFilePath);
  return executeDetectRun({
    settings,
    environmentKey: overrides.environmentKey ?? existingRun.summary.environmentKey,
    customBaseUrl: overrides.customBaseUrl,
    fileName: existingRun.requestBody.fileName,
    mimeType: existingRun.requestBody.mimeType,
    fileSize: buffer.byteLength,
    fileBuffer: buffer,
    filePath: overrides.filePath ?? existingRun.requestBody.filePath,
    notes: overrides.notes ?? existingRun.requestBody.notes,
  });
}

function escapeCsvValue(value: string | number | boolean | null): string {
  const stringValue = value == null ? "" : String(value);
  return `"${stringValue.replace(/"/g, '""')}"`;
}

export function summariesToCsv(summaries: RunSummary[]): string {
  const headers = [
    "runId",
    "createdAt",
    "environmentKey",
    "fileName",
    "filePath",
    "fileExtension",
    "responseStatus",
    "responseCode",
    "responseMessage",
    "durationMs",
    "exactCount",
    "probableCount",
    "predBinaryLabel",
    "predDocumentType",
    "outcomeCategory",
    "reviewStatus",
    "reviewRemark",
    "reviewUpdatedAt",
  ];

  const rows = summaries.map((summary) =>
    [
      summary.runId,
      summary.createdAt,
      summary.environmentKey,
      summary.request.fileName,
      summary.request.filePath,
      summary.request.fileExtension,
      summary.api.responseStatus,
      summary.api.responseCode,
      summary.api.responseMessage,
      summary.timing.durationMs,
      summary.result.exactCount,
      summary.result.probableCount,
      summary.raw.predBinaryLabel,
      summary.raw.predDocumentType,
      summary.derived.outcomeCategory,
      summary.review.status,
      summary.review.remark,
      summary.review.updatedAt,
    ]
      .map(escapeCsvValue)
      .join(","),
  );

  return `${headers.join(",")}\n${rows.join("\n")}\n`;
}
