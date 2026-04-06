import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { ensureAppDirectories, fileExists, getStoragePaths } from "../lib/paths.js";
import {
  clearStoredHistory,
  isClearHistoryPasswordValid,
} from "../lib/runs.js";

const tempRoots: string[] = [];

async function createTempStorageRoot(): Promise<ReturnType<typeof getStoragePaths>> {
  const root = await mkdtemp(path.join(os.tmpdir(), "pii-miner-clear-history-"));
  tempRoots.push(root);
  const storagePaths = getStoragePaths(root);
  await ensureAppDirectories(storagePaths);
  return storagePaths;
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("clearStoredHistory", () => {
  it("deletes all runs, removes stats cache, and preserves config and exports", async () => {
    const storagePaths = await createTempStorageRoot();
    const firstRun = path.join(storagePaths.runsDir, "2026", "04", "06", "run-1");
    const secondRun = path.join(storagePaths.runsDir, "2026", "04", "07", "run-2");
    const exportFile = path.join(storagePaths.exportsDir, "history-export.json");
    const statsCacheFile = path.join(storagePaths.statsDir, "cache.json");

    await mkdir(path.join(firstRun, "uploaded"), { recursive: true });
    await mkdir(path.join(secondRun, "uploaded"), { recursive: true });
    await writeFile(path.join(firstRun, "summary.json"), "{}\n");
    await writeFile(path.join(secondRun, "summary.json"), "{}\n");
    await writeFile(path.join(firstRun, "uploaded", "sample.pdf"), "pdf");
    await writeFile(storagePaths.configFile, "{}\n");
    await writeFile(exportFile, "export");
    await writeFile(statsCacheFile, "{}\n");

    const clearedRunCount = await clearStoredHistory(storagePaths);

    expect(clearedRunCount).toBe(2);
    expect(await fileExists(storagePaths.configFile)).toBe(true);
    expect(await fileExists(exportFile)).toBe(true);
    expect(await fileExists(statsCacheFile)).toBe(false);
    expect(await readdir(storagePaths.runsDir)).toEqual([]);
  });

  it("returns zero when no stored runs exist", async () => {
    const storagePaths = await createTempStorageRoot();

    const clearedRunCount = await clearStoredHistory(storagePaths);

    expect(clearedRunCount).toBe(0);
    expect(await fileExists(storagePaths.runsDir)).toBe(true);
  });
});

describe("isClearHistoryPasswordValid", () => {
  it("only accepts the exact case-sensitive password", () => {
    expect(isClearHistoryPasswordValid("Gravity")).toBe(true);
    expect(isClearHistoryPasswordValid("gravity")).toBe(false);
    expect(isClearHistoryPasswordValid("")).toBe(false);
  });
});
