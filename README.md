# PII Miner Tester

Internal QA app for testing `POST /pii-miner/v1/detect` with:

- React + Vite frontend
- Local Node service proxy
- File-backed run history in local app data
- History browsing, reruns, exports, and stats

## Project layout

- `src/`: frontend SPA
- `server/`: local service and storage logic
- `shared/`: cross-runtime TypeScript types
- `api_details.md`: API contract source

## Local development

1. Install dependencies:

```powershell
npm.cmd install
```

2. Start the local service and Vite client:

```powershell
npm.cmd run dev
```

3. Open the client:

```text
http://localhost:5173
```

The local Node service listens on `http://localhost:4179`.

## Build and run

```powershell
npm.cmd run build
npm.cmd start
```

## Test

```powershell
npm.cmd test
```

## History storage

The service writes data into the machine-local app-data directory:

- Windows: `%LOCALAPPDATA%\\pii-miner-tester`

Each run stores:

- uploaded file copy
- request metadata
- normalized summary
- raw upstream JSON response when available
- raw text/error artifacts for transport or invalid-response cases
