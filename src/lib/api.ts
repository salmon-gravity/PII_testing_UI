import type {
  AppSettings,
  HistoryQuery,
  HistoryResponse,
  ReviewStatus,
  RunRecord,
  StatsResponse,
} from "../../shared/types";

async function request<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload
        ? String((payload as { message?: unknown }).message)
        : `${response.status} ${response.statusText}`;
    throw new Error(message);
  }

  return payload as T;
}

function buildQueryString(query: Record<string, unknown>): string {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value == null || value === "") {
      continue;
    }

    searchParams.set(key, String(value));
  }

  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : "";
}

export const api = {
  getSettings(): Promise<AppSettings> {
    return request<AppSettings>("/api/settings");
  },

  saveSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
    return request<AppSettings>("/api/settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(settings),
    });
  },

  detect(formData: FormData): Promise<RunRecord> {
    return request<RunRecord>("/api/detect", {
      method: "POST",
      body: formData,
    });
  },

  getHistory(query: HistoryQuery): Promise<HistoryResponse> {
    return request<HistoryResponse>(`/api/history${buildQueryString(query)}`);
  },

  clearHistory(password: string): Promise<{ ok: true; clearedRunCount: number }> {
    return request<{ ok: true; clearedRunCount: number }>("/api/history/clear", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
    });
  },

  getRun(runId: string): Promise<RunRecord> {
    return request<RunRecord>(`/api/history/${encodeURIComponent(runId)}`);
  },

  saveRunReview(
    runId: string,
    review: { status: ReviewStatus; remark: string },
  ): Promise<RunRecord> {
    return request<RunRecord>(`/api/history/${encodeURIComponent(runId)}/review`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(review),
    });
  },

  rerun(runId: string, overrides?: Record<string, unknown>): Promise<RunRecord> {
    return request<RunRecord>(`/api/history/${encodeURIComponent(runId)}/rerun`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(overrides ?? {}),
    });
  },

  getStats(query: HistoryQuery = {}): Promise<StatsResponse> {
    return request<StatsResponse>(`/api/stats${buildQueryString(query)}`);
  },

  downloadResponseUrl(runId: string): string {
    return `/api/history/${encodeURIComponent(runId)}/download-response`;
  },

  uploadedFileUrl(runId: string, options?: { download?: boolean }): string {
    const searchParams = new URLSearchParams();
    if (options?.download) {
      searchParams.set("download", "1");
    }

    const query = searchParams.toString();
    return `/api/history/${encodeURIComponent(runId)}/file${query ? `?${query}` : ""}`;
  },

  exportHistoryUrl(query: HistoryQuery & { format?: "json" | "csv" }): string {
    return `/api/history/export${buildQueryString(query)}`;
  },
};
