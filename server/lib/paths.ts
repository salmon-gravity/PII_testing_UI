import { randomBytes } from "node:crypto";
import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { AppSettings, EnvironmentKey } from "../../shared/types.js";

export const LOCAL_SERVICE_PORT = 4179;
export const DETECT_ENDPOINT_PATH = "/pii-miner/v1/detect";

export type StoragePaths = {
  root: string;
  configDir: string;
  configFile: string;
  runsDir: string;
  statsDir: string;
  exportsDir: string;
};

export const DEFAULT_SETTINGS: AppSettings = {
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

export function getAppDataRoot(): string {
  const baseDirectory =
    process.env.LOCALAPPDATA ?? path.join(os.homedir(), ".local", "share");
  return path.join(baseDirectory, "pii-miner-tester");
}

export function getStoragePaths(root = getAppDataRoot()): StoragePaths {
  return {
    root,
    configDir: path.join(root, "config"),
    configFile: path.join(root, "config", "settings.json"),
    runsDir: path.join(root, "runs"),
    statsDir: path.join(root, "stats"),
    exportsDir: path.join(root, "exports"),
  };
}

export async function ensureAppDirectories(
  storagePaths = getStoragePaths(),
): Promise<void> {
  await Promise.all([
    mkdir(storagePaths.configDir, { recursive: true }),
    mkdir(storagePaths.runsDir, { recursive: true }),
    mkdir(storagePaths.statsDir, { recursive: true }),
    mkdir(storagePaths.exportsDir, { recursive: true }),
  ]);
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function readJsonFile<T>(filePath: string): Promise<T | null> {
  if (!(await fileExists(filePath))) {
    return null;
  }

  const content = await readFile(filePath, "utf8");
  return JSON.parse(content) as T;
}

export async function writeJsonFile(
  filePath: string,
  value: unknown,
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function writeTextFile(
  filePath: string,
  value: string,
): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, value, "utf8");
}

export async function listSummaryFiles(rootDirectory: string): Promise<string[]> {
  if (!(await fileExists(rootDirectory))) {
    return [];
  }

  const results: string[] = [];
  const entries = await readdir(rootDirectory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(rootDirectory, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listSummaryFiles(fullPath)));
      continue;
    }

    if (entry.isFile() && entry.name === "summary.json") {
      results.push(fullPath);
    }
  }

  return results;
}

export function sanitizeFileName(fileName: string): string {
  return (fileName || "upload.bin")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160) || "upload.bin";
}

export function getFileExtension(fileName: string): string {
  return path.extname(fileName).toLowerCase();
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function buildRunId(now = new Date()): string {
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
  ].join("");
  const clock = [pad(now.getHours()), pad(now.getMinutes()), pad(now.getSeconds())].join(
    "",
  );

  return `${stamp}-${clock}-${randomBytes(2).toString("hex")}`;
}

export function getRunDirectory(
  storagePaths: StoragePaths,
  runId: string,
): string {
  const [datePart] = runId.split("-");
  if (!datePart || !/^\d{8}$/.test(datePart)) {
    throw new Error(`Invalid run id: ${runId}`);
  }

  return path.join(
    storagePaths.runsDir,
    datePart.slice(0, 4),
    datePart.slice(4, 6),
    datePart.slice(6, 8),
    runId,
  );
}

export function resolveBaseUrl(
  settings: AppSettings,
  environmentKey: EnvironmentKey,
  customBaseUrl?: string,
): string {
  const candidate =
    environmentKey === "custom"
      ? customBaseUrl || settings.endpoints.custom
      : settings.endpoints[environmentKey];

  const normalized = candidate.trim().replace(/\/+$/, "");
  if (!normalized) {
    throw new Error(`No base URL configured for ${environmentKey}.`);
  }

  return normalized;
}

export function resolveDetectUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${DETECT_ENDPOINT_PATH}`;
}
