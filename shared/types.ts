export type EnvironmentKey = "local" | "dev" | "custom";
export type ReviewStatus = "correct" | "partially_correct" | "incorrect";

export type OutcomeCategory =
  | "success_with_match"
  | "success_no_match"
  | "expected_failure"
  | "transport_failure"
  | "unexpected_response";

export type DetectResultItem = {
  file: string;
  data_point_array: number[];
  data_point_name_array: string[];
  probable_data_point_master: string[];
  probable_data_point_master_id: number[];
};

export type RawLabelScore = {
  label: string;
  score: number;
};

export type HeadPrediction = {
  label: string;
  score: number;
  top_labels: RawLabelScore[];
};

export type DetectRawResults = {
  file: string;
  pred_binary_label: string;
  pred_document_type: string;
  raw_document_type: string;
  document_type_score: number;
  subtype_source: string;
  head_used: boolean;
  head_prediction: HeadPrediction;
};

export type DetectApiResponse = {
  action: string;
  responseStatus: number;
  responseCode: string;
  responseMessage: string;
  totalSize: number;
  totalPages: number;
  currentPage: number;
  currentSize: number;
  lastPage: boolean;
  results: DetectResultItem[];
  requestLog: unknown | null;
  lNodeResponse: unknown[];
  raw_results?: DetectRawResults;
};

export type AppSettings = {
  endpoints: Record<EnvironmentKey, string>;
  retentionDays: number | null;
  maxStoredFileSizeWarningMb: number;
  exportFormat: "json" | "csv";
  hideRawJsonByDefault: boolean;
};

export type StoredRequestRecord = {
  runId: string;
  createdAt: string;
  machineTimeZone: string;
  environmentKey: EnvironmentKey;
  baseUrl: string;
  endpointPath: string;
  detectUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileExtension: string;
  filePath: string;
  notes: string;
};

export type RunSummary = {
  runId: string;
  createdAt: string;
  machineTimeZone: string;
  environmentKey: EnvironmentKey;
  baseUrl: string;
  endpointPath: string;
  request: {
    fileName: string;
    fileSize: number;
    mimeType: string;
    fileExtension: string;
    filePath: string;
    notes: string;
  };
  storage: {
    runDir: string;
    uploadedFilePath: string;
  };
  timing: {
    startedAt: string;
    completedAt: string;
    durationMs: number;
  };
  transport: {
    ok: boolean;
    httpStatus: number | null;
    errorMessage: string | null;
  };
  api: {
    action: string;
    responseStatus: number | null;
    responseCode: string;
    responseMessage: string;
    hasRawResults: boolean;
    rawEnvelopeAvailable: boolean;
  };
  result: {
    file: string;
    exactIds: number[];
    exactNames: string[];
    probableIds: number[];
    probableNames: string[];
    exactCount: number;
    probableCount: number;
  };
  raw: {
    predBinaryLabel: string;
    predDocumentType: string;
    rawDocumentType: string;
    documentTypeScore: number;
    subtypeSource: string;
    headUsed: boolean;
    topLabels: RawLabelScore[];
  };
  derived: {
    outcomeCategory: OutcomeCategory;
    isSensitive: boolean;
    hasExactMatch: boolean;
    hasProbableMatch: boolean;
  };
  review: {
    status: ReviewStatus | null;
    remark: string;
    updatedAt: string | null;
  };
};

export type RunRecord = {
  summary: RunSummary;
  requestBody: StoredRequestRecord;
  rawResponse: DetectApiResponse | null;
  rawResponseText: string | null;
  error: {
    kind: "transport" | "unexpected_response" | "";
    message: string;
    details?: unknown;
  } | null;
};

export type HistoryQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  environmentKey?: EnvironmentKey | "";
  responseStatus?: string;
  responseCode?: string;
  fileExtension?: string;
  hasExactMatch?: string;
  hasProbableMatch?: string;
  predBinaryLabel?: string;
  predDocumentType?: string;
  outcomeCategory?: OutcomeCategory | "";
  sortBy?: "createdAt" | "durationMs" | "fileName" | "responseCode";
  sortDirection?: "asc" | "desc";
};

export type HistoryResponse = {
  items: RunSummary[];
  total: number;
  page: number;
  pageSize: number;
};

export type CountStat = {
  label: string;
  count: number;
};

export type TimelineStat = {
  period: string;
  total: number;
  failures?: number;
};

export type StatsResponse = {
  totalRuns: number;
  successCount: number;
  failureCount: number;
  successWithExactMatchCount: number;
  successWithNoMatchCount: number;
  averageLatencyMs: number;
  p95LatencyMs: number;
  byResponseCode: CountStat[];
  byFileExtension: CountStat[];
  byEnvironment: CountStat[];
  topExactMatches: CountStat[];
  topProbableMatches: CountStat[];
  topPredictedDocumentTypes: CountStat[];
  dailyVolume: TimelineStat[];
  weeklyVolume: TimelineStat[];
  failureTrend: TimelineStat[];
};
