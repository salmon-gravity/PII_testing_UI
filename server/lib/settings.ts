import type { AppSettings } from "../../shared/types.js";
import {
  DEFAULT_SETTINGS,
  ensureAppDirectories,
  getStoragePaths,
  readJsonFile,
  writeJsonFile,
} from "./paths.js";

function normalizePositiveNumber(value: number | null | undefined): number | null {
  if (value == null || Number.isNaN(value)) {
    return null;
  }

  const normalized = Math.max(1, Math.floor(value));
  return Number.isFinite(normalized) ? normalized : null;
}

function normalizeSettings(input: Partial<AppSettings> | null): AppSettings {
  return {
    endpoints: {
      ...DEFAULT_SETTINGS.endpoints,
      ...(input?.endpoints ?? {}),
    },
    retentionDays: normalizePositiveNumber(input?.retentionDays),
    maxStoredFileSizeWarningMb:
      normalizePositiveNumber(input?.maxStoredFileSizeWarningMb) ??
      DEFAULT_SETTINGS.maxStoredFileSizeWarningMb,
    exportFormat: input?.exportFormat === "csv" ? "csv" : "json",
    hideRawJsonByDefault: Boolean(input?.hideRawJsonByDefault),
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const storagePaths = getStoragePaths();
  await ensureAppDirectories(storagePaths);
  const storedSettings = await readJsonFile<Partial<AppSettings>>(storagePaths.configFile);
  const normalizedSettings = normalizeSettings(storedSettings);

  if (!storedSettings) {
    await writeJsonFile(storagePaths.configFile, normalizedSettings);
  }

  return normalizedSettings;
}

export async function saveSettings(
  nextSettings: Partial<AppSettings>,
): Promise<AppSettings> {
  const storagePaths = getStoragePaths();
  await ensureAppDirectories(storagePaths);

  const current = await loadSettings();
  const merged = normalizeSettings({
    ...current,
    ...nextSettings,
    endpoints: {
      ...current.endpoints,
      ...(nextSettings.endpoints ?? {}),
    },
  });

  await writeJsonFile(storagePaths.configFile, merged);
  return merged;
}
