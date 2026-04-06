# `/pii-miner/v1/detect` API Details

This document is for frontend developers integrating the PII file-detection API.

It describes the current implemented contract for:

- local: `http://localhost:8001/pii-miner/v1/detect`
- live/dev: `http://dev.gravity.ind.in:9098/pii-miner/v1/detect`

Keep the base URL environment-specific in frontend code. Do not hardcode one URL in application logic.

## Overview

Use this API when the frontend needs to upload a file and get:

- exact matched PII data point IDs
- exact matched PII data point names
- probable matched data point names and IDs
- raw classification output for debugging or advanced UI use

The API accepts a single uploaded file per request.

## Method And Content Type

- Method: `POST`
- Route: `/pii-miner/v1/detect`
- Request type: `multipart/form-data`

Do not send JSON to this endpoint.

## Base URLs

Use one of these depending on environment:

- Local: `http://localhost:8001/pii-miner/v1/detect`
- Live/Dev: `http://dev.gravity.ind.in:9098/pii-miner/v1/detect`

Recommended frontend config example:

```ts
const API_BASE_URL = import.meta.env.VITE_PII_MINER_BASE_URL;
const DETECT_URL = `${API_BASE_URL}/pii-miner/v1/detect`;
```

## Request Fields

The request must be sent as `multipart/form-data`.

### Required

- `file`
  - Type: file/binary
  - The uploaded document/image to scan

### Optional

- `file_path`
  - Type: text
  - Logical path of the file in the source system
  - Example: `/uploads/customer/pan_card.jpg`
  - This is not the user's browser local file path

If `file_path` is omitted, the backend still processes the upload.

## Supported File Types

The backend currently supports:

- Images: `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp`, `.avif`, `.heic`, `.heif`
- PDF: `.pdf`
- Office documents: `.doc`, `.docx`, `.ppt`, `.pptx`, `.xls`, `.xlsx`

The backend can also detect unsupported or not-yet-implemented files from file bytes, even if `file_path` or MIME type is wrong.

Examples of unsupported or not implemented content:

- ZIP / 7Z / GZIP / TAR archives
- Windows executables
- audio files
- video files

## Frontend Usage

### Browser `fetch` Example

Do not manually set the `Content-Type` header when sending `FormData`. The browser will set the correct multipart boundary automatically.

```ts
async function detectPii(file: File, filePath?: string) {
  const formData = new FormData();
  formData.append("file", file);

  if (filePath) {
    formData.append("file_path", filePath);
  }

  const response = await fetch("http://dev.gravity.ind.in:9098/pii-miner/v1/detect", {
    method: "POST",
    body: formData,
  });

  const data = await response.json();

  if (data.responseStatus !== 1) {
    throw new Error(data.responseMessage || "PII detection failed");
  }

  return data;
}
```

### cURL Example For Local

```bash
curl --location 'http://localhost:8001/pii-miner/v1/detect' \
--form 'file=@"/path/to/sample.jpg"' \
--form 'file_path="/data/sample.jpg"'
```

### cURL Example For Live/Dev

```bash
curl --location 'http://dev.gravity.ind.in:9098/pii-miner/v1/detect' \
--form 'file=@"/path/to/sample.jpg"' \
--form 'file_path="/data/sample.jpg"'
```

## Response Envelope

The API returns a standard response envelope.

### Top-Level Fields

- `action`: string
  - Example: `"PII Detection"`
- `responseStatus`: number
  - `1` = success/completed processing
  - `0` = failure
- `responseCode`: string
  - Business/result code
- `responseMessage`: string
  - Human-readable message
- `totalSize`: number
- `totalPages`: number
- `currentPage`: number
- `currentSize`: number
- `lastPage`: boolean
- `results`: array
- `requestLog`: currently `null`
- `lNodeResponse`: currently `[]`
- `raw_results`: present only on success

### Important Frontend Rule

Do not use HTTP status alone to determine success.

Expected detection failures usually still return HTTP `200`.

Always check:

- `responseStatus`
- `responseCode`
- `responseMessage`

## Result Item Structure

On success, `results` contains exactly one item.

```json
{
  "file": "/data/sample.jpg",
  "data_point_array": [275, 416],
  "data_point_name_array": [
    "PAN Card (scanned / e-PAN from NSDL)",
    "PAN Card"
  ],
  "probable_data_point_master": ["Aadhaar Card"],
  "probable_data_point_master_id": [273, 274, 291]
}
```

### Result Fields

- `file`: string
  - Logical file path used in the response
  - Usually equals the provided `file_path`
  - If `file_path` is omitted, it may fall back to the uploaded filename

- `data_point_array`: `number[]`
  - Exact matched data point IDs

- `data_point_name_array`: `string[]`
  - Exact matched data point names
  - Same order as `data_point_array`

- `probable_data_point_master`: `string[]`
  - Probable matched data point names

- `probable_data_point_master_id`: `number[]`
  - Probable matched data point IDs

## `raw_results` Structure

`raw_results` is included only on success.

It is useful for debugging, audit views, admin tools, or advanced UI display. It is not required for basic integration.

```json
{
  "file": "/data/sample.jpg",
  "pred_binary_label": "sensitive",
  "pred_document_type": "pan_card",
  "raw_document_type": "pan_card",
  "document_type_score": 0.9851,
  "subtype_source": "classifier",
  "head_used": true,
  "head_prediction": {
    "label": "pan_card",
    "score": 0.9851,
    "top_labels": [
      { "label": "pan_card", "score": 0.9851 },
      { "label": "aadhaar_card", "score": 0.1732 }
    ]
  }
}
```

### `raw_results` Fields

- `file`: string
- `pred_binary_label`: string
  - Example: `"sensitive"` or `"not_sensitive"`
- `pred_document_type`: string
  - Final detected document type
- `raw_document_type`: string
  - Raw detected document type before any response shaping
- `document_type_score`: number
  - Confidence score for detected document type
- `subtype_source`: string
  - Example: `"classifier"`
- `head_used`: boolean
  - Whether classifier/head output was used
- `head_prediction`: object
  - `label`: string
  - `score`: number
  - `top_labels`: array of `{ label, score }`

## Success Behavior Notes

### 1. Sensitive File With Matches

If the file is processed successfully and matches are found:

- `responseStatus = 1`
- `responseCode = "980000"`
- `results[0].data_point_array` may contain IDs
- `results[0].probable_data_point_master` may contain probable values
- `raw_results` is present

### 2. Non-Sensitive Or No Confident Match

The API can still return success even when no exact/probable PII data points are found.

Example:

```json
{
  "action": "PII Detection",
  "responseStatus": 1,
  "responseCode": "980000",
  "responseMessage": "SUCCESS",
  "totalSize": 1,
  "totalPages": 1,
  "currentPage": 1,
  "currentSize": 1,
  "lastPage": true,
  "results": [
    {
      "file": "/data/banner.jpg",
      "data_point_array": [],
      "data_point_name_array": [],
      "probable_data_point_master": [],
      "probable_data_point_master_id": []
    }
  ],
  "requestLog": null,
  "lNodeResponse": [],
  "raw_results": {
    "file": "/data/banner.jpg",
    "pred_binary_label": "not_sensitive",
    "pred_document_type": "",
    "raw_document_type": "",
    "document_type_score": 0.0,
    "subtype_source": "",
    "head_used": false,
    "head_prediction": {
      "label": "",
      "score": 0.0,
      "top_labels": []
    }
  }
}
```

Frontend interpretation:

- request completed successfully
- no exact/probable PII data points were found

## Failure Behavior Notes

On expected failures:

- HTTP status is usually still `200`
- `responseStatus = 0`
- `results = []`
- `raw_results` is not present

## Failure Codes

### `980010` Unsupported File Type / Not Implemented Media

Use when the uploaded content is unsupported or is a recognized but not supported media type.

Examples:

- ZIP archive
- Windows executable
- video file
- audio file

Example response:

```json
{
  "action": "PII Detection",
  "responseStatus": 0,
  "responseCode": "980010",
  "responseMessage": "This file type is not supported for PII detection: ZIP archive.",
  "totalSize": 0,
  "totalPages": 0,
  "currentPage": 0,
  "currentSize": 0,
  "lastPage": false,
  "results": [],
  "requestLog": null,
  "lNodeResponse": []
}
```

### `980011` Detection Error

Use when the content type is supported, but the actual file is corrupt or unreadable.

Examples:

- corrupt PDF
- corrupt image
- Office document could not be converted

Example response:

```json
{
  "action": "PII Detection",
  "responseStatus": 0,
  "responseCode": "980011",
  "responseMessage": "The uploaded PDF is corrupt or unreadable.",
  "totalSize": 0,
  "totalPages": 0,
  "currentPage": 0,
  "currentSize": 0,
  "lastPage": false,
  "results": [],
  "requestLog": null,
  "lNodeResponse": []
}
```

### `980012` Invalid Upload Request

Use when the request itself is invalid.

Examples:

- no file uploaded
- uploaded file is empty
- uploaded file stream could not be read

Example response:

```json
{
  "action": "PII Detection",
  "responseStatus": 0,
  "responseCode": "980012",
  "responseMessage": "No file was uploaded.",
  "totalSize": 0,
  "totalPages": 0,
  "currentPage": 0,
  "currentSize": 0,
  "lastPage": false,
  "results": [],
  "requestLog": null,
  "lNodeResponse": []
}
```

### `980013` File Type Could Not Be Determined

Use when the backend cannot determine the file type from bytes, MIME type, or path metadata.

Typical message:

```text
Could not determine the file type. Provide a valid file_path or upload a recognizable PDF, Office document, or image.
```

### `980014` Processing Dependency Unavailable

Use when a required backend dependency is missing.

Example:

- LibreOffice not available for Office conversion

Typical message:

```text
Office document conversion is unavailable because LibreOffice is not installed or LIBREOFFICE_BINARY is incorrect.
```

### `980015` Processing Timeout

Use when backend processing times out.

Example:

- Office document conversion took too long

Typical message:

```text
Office document conversion timed out.
```

## Supported Frontend Parsing Strategy

Use this order in frontend code:

1. Wait for JSON response
2. Check `responseStatus`
3. If `responseStatus === 0`, use `responseCode` and `responseMessage`
4. If `responseStatus === 1`, read `results[0]`
5. Only read `raw_results` if it exists

Example:

```ts
const body = await response.json();

if (body.responseStatus !== 1) {
  return {
    ok: false,
    code: body.responseCode,
    message: body.responseMessage,
  };
}

const result = body.results?.[0];

return {
  ok: true,
  file: result?.file ?? "",
  exactIds: result?.data_point_array ?? [],
  exactNames: result?.data_point_name_array ?? [],
  probableNames: result?.probable_data_point_master ?? [],
  probableIds: result?.probable_data_point_master_id ?? [],
  rawResults: body.raw_results ?? null,
};
```

## Suggested TypeScript Types

```ts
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
```

## Frontend Checklist

- Choose the base URL by environment
- Build a `FormData` object
- Append `file`
- Optionally append `file_path`
- Send `POST /pii-miner/v1/detect`
- Check `responseStatus`
- Use `responseCode` and `responseMessage` for error UI
- On success, read `results[0]`
- Treat empty arrays on success as "no confident PII match found"
- Read `raw_results` only if present
