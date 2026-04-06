import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import cors from "cors";
import express from "express";
import multer from "multer";

import type { EnvironmentKey, HistoryQuery } from "../shared/types.js";
import { aggregateStats } from "./lib/stats.js";
import { fileExists, getAppDataRoot, getRunDirectory, getStoragePaths } from "./lib/paths.js";
import {
  clearStoredHistory,
  isClearHistoryPasswordValid,
  isReviewStatus,
  executeDetectRun,
  filterSummaries,
  listHistory,
  loadAllSummaries,
  loadRunRecord,
  rerunStoredRun,
  sortSummaries,
  summariesToCsv,
  updateRunReview,
} from "./lib/runs.js";
import { loadSettings, saveSettings } from "./lib/settings.js";

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024,
  },
});

function firstQueryValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0] : undefined;
  }

  return typeof value === "string" ? value : undefined;
}

function toOptionalNumber(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function toHistoryQuery(query: Record<string, unknown>): HistoryQuery {
  return {
    page: toOptionalNumber(firstQueryValue(query.page)),
    pageSize: toOptionalNumber(firstQueryValue(query.pageSize)),
    search: firstQueryValue(query.search),
    dateFrom: firstQueryValue(query.dateFrom),
    dateTo: firstQueryValue(query.dateTo),
    environmentKey: firstQueryValue(query.environmentKey) as EnvironmentKey | "",
    responseStatus: firstQueryValue(query.responseStatus),
    responseCode: firstQueryValue(query.responseCode),
    fileExtension: firstQueryValue(query.fileExtension),
    hasExactMatch: firstQueryValue(query.hasExactMatch),
    hasProbableMatch: firstQueryValue(query.hasProbableMatch),
    predBinaryLabel: firstQueryValue(query.predBinaryLabel),
    predDocumentType: firstQueryValue(query.predDocumentType),
    outcomeCategory: firstQueryValue(query.outcomeCategory) as HistoryQuery["outcomeCategory"],
    sortBy: firstQueryValue(query.sortBy) as HistoryQuery["sortBy"],
    sortDirection: firstQueryValue(query.sortDirection) as HistoryQuery["sortDirection"],
  };
}

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    appDataRoot: getAppDataRoot(),
  });
});

app.get("/api/settings", async (_request, response, next) => {
  try {
    response.json(await loadSettings());
  } catch (error) {
    next(error);
  }
});

app.put("/api/settings", async (request, response, next) => {
  try {
    response.json(await saveSettings(request.body ?? {}));
  } catch (error) {
    next(error);
  }
});

app.post("/api/detect", upload.single("file"), async (request, response, next) => {
  try {
    if (!request.file || request.file.size === 0) {
      response.status(400).json({
        message: "A non-empty file upload is required.",
      });
      return;
    }

    const settings = await loadSettings();
    const runRecord = await executeDetectRun({
      settings,
      environmentKey: ((request.body.environmentKey as EnvironmentKey | undefined) ??
        "dev") as EnvironmentKey,
      customBaseUrl: request.body.customBaseUrl as string | undefined,
      fileName: request.file.originalname,
      mimeType: request.file.mimetype,
      fileSize: request.file.size,
      fileBuffer: request.file.buffer,
      filePath: request.body.file_path as string | undefined,
      notes: request.body.notes as string | undefined,
    });

    response.json(runRecord);
  } catch (error) {
    next(error);
  }
});

app.get("/api/history/export", async (request, response, next) => {
  try {
    const query = toHistoryQuery(request.query);
    const filtered = sortSummaries(filterSummaries(await loadAllSummaries(), query), query);
    const format = firstQueryValue(request.query.format) === "csv" ? "csv" : "json";

    if (format === "csv") {
      response.setHeader("Content-Type", "text/csv; charset=utf-8");
      response.setHeader(
        "Content-Disposition",
        `attachment; filename="pii-miner-history-${Date.now()}.csv"`,
      );
      response.send(summariesToCsv(filtered));
      return;
    }

    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="pii-miner-history-${Date.now()}.json"`,
    );
    response.send(JSON.stringify(filtered, null, 2));
  } catch (error) {
    next(error);
  }
});

app.get("/api/history", async (request, response, next) => {
  try {
    response.json(await listHistory(toHistoryQuery(request.query)));
  } catch (error) {
    next(error);
  }
});

app.post("/api/history/clear", async (request, response, next) => {
  try {
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";

    if (!isClearHistoryPasswordValid(password)) {
      response.status(403).json({ message: "Incorrect password." });
      return;
    }

    const clearedRunCount = await clearStoredHistory();
    response.json({
      ok: true,
      clearedRunCount,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/history/:runId/download-response", async (request, response, next) => {
  try {
    const runDir = getRunDirectory(getStoragePaths(), request.params.runId);
    const responseJsonPath = path.join(runDir, "response.json");
    const responseTextPath = path.join(runDir, "response.raw.txt");
    const errorPath = path.join(runDir, "error.json");

    if (await fileExists(responseJsonPath)) {
      response.download(responseJsonPath, `${request.params.runId}-response.json`);
      return;
    }

    if (await fileExists(responseTextPath)) {
      response.download(responseTextPath, `${request.params.runId}-response.txt`);
      return;
    }

    if (await fileExists(errorPath)) {
      response.download(errorPath, `${request.params.runId}-error.json`);
      return;
    }

    response.status(404).json({
      message: "Stored response artifact was not found for this run.",
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/history/:runId/file", async (request, response, next) => {
  try {
    const runRecord = await loadRunRecord(request.params.runId);
    if (!runRecord) {
      response.status(404).json({ message: "Run not found." });
      return;
    }

    const filePath = runRecord.summary.storage.uploadedFilePath;
    if (!(await fileExists(filePath))) {
      response.status(404).json({ message: "Stored uploaded file was not found." });
      return;
    }

    const disposition = request.query.download === "1" ? "attachment" : "inline";
    const safeFileName = path.basename(runRecord.summary.request.fileName);

    response.setHeader(
      "Content-Type",
      runRecord.summary.request.mimeType || "application/octet-stream",
    );
    response.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${safeFileName.replace(/"/g, "")}"`,
    );
    response.sendFile(path.resolve(filePath));
  } catch (error) {
    next(error);
  }
});

app.get("/api/history/:runId", async (request, response, next) => {
  try {
    const runRecord = await loadRunRecord(request.params.runId);
    if (!runRecord) {
      response.status(404).json({ message: "Run not found." });
      return;
    }

    response.json(runRecord);
  } catch (error) {
    next(error);
  }
});

app.put("/api/history/:runId/review", async (request, response, next) => {
  try {
    const status =
      typeof request.body?.status === "string" ? request.body.status : "";
    const remark =
      typeof request.body?.remark === "string" ? request.body.remark.trim() : "";

    if (!isReviewStatus(status)) {
      response.status(400).json({
        message: "Review status must be one of: correct, partially_correct, incorrect.",
      });
      return;
    }

    const updatedRun = await updateRunReview(request.params.runId, status, remark);
    if (!updatedRun) {
      response.status(404).json({ message: "Run not found." });
      return;
    }

    response.json(updatedRun);
  } catch (error) {
    next(error);
  }
});

app.post("/api/history/:runId/rerun", async (request, response, next) => {
  try {
    const settings = await loadSettings();
    const rerun = await rerunStoredRun(request.params.runId, settings, request.body ?? {});
    response.json(rerun);
  } catch (error) {
    next(error);
  }
});

app.get("/api/stats", async (request, response, next) => {
  try {
    const query = toHistoryQuery(request.query);
    const summaries = sortSummaries(filterSummaries(await loadAllSummaries(), query), query);
    response.json(aggregateStats(summaries));
  } catch (error) {
    next(error);
  }
});

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);
const clientDistDirectory = [
  path.resolve(currentDirectory, "../dist"),
  path.resolve(currentDirectory, "../../dist"),
].find((candidate) => existsSync(path.join(candidate, "index.html")));

if (clientDistDirectory) {
  app.use(express.static(clientDistDirectory));
  app.get(/^(?!\/api).*/, (_request, response) => {
    response.sendFile(path.join(clientDistDirectory, "index.html"));
  });
}

app.use(
  (
    error: Error & { code?: string },
    _request: express.Request,
    response: express.Response,
    _next: express.NextFunction,
  ) => {
    const statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 500;
    response.status(statusCode).json({
      message: error.message || "An unexpected server error occurred.",
    });
  },
);

const port = Number(process.env.PORT) || 4179;

loadSettings()
  .then(() => {
    app.listen(port, () => {
      console.log(`PII Miner local service listening on http://localhost:${port}`);
      console.log(`History root: ${getAppDataRoot()}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize settings", error);
    process.exitCode = 1;
  });
