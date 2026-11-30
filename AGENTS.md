# AGENTS.md — SFN Educator Engineering Constitution

This file provides shared instructions for all AI coding agents working on **SFN Educator (GCC FSI Academy & Client Defense Simulator)**.

## Spec-Driven Development (SDD)
- **Source of Truth:** `specs/sfn-educator.spec.md` defines the architecture, API contracts, guardrails, and BDD acceptance criteria. Update the spec before making behavioral changes.
- **No Unvalidated Output:** Every feature or bug fix must be backed by automated tests (`npm test`) and a clean production build (`npm run build`).
- **Keep Docs in Sync:** Update `README.md` and `CHANGELOG.md` whenever features, endpoints, or configuration flags change.

## Architecture & Conventions
- **Frontend (`src/`):** React 19 + TypeScript + Tailwind CSS. Domain content lives in `src/data/` and is shared with the backend rubric in `shared/`.
- **Backend (`server/`):** Express 5 + TypeScript. Serves the Vite production bundle from `dist/` and exposes `/api/health` and `/api/evaluate`.
- **AI Evaluation:** Uses `@google/genai` (Vertex AI / Agent Platform) with `gemini-4-hydrogen` by default (`GEMINI_MODEL` env var). Must always support deterministic fallback when GCP credentials are unavailable.
- **Context Hygiene:** All user text passed to LLMs or structured logs must pass through `server/lib/sanitize.ts` to redact PII (emails, CPF/CNPJ, secrets).
- **Cloud Run Contract:** Server MUST listen on `0.0.0.0` and `process.env.PORT || 8080`.

## Commands
- `npm run dev` — Run Vite frontend + Express backend locally
- `npm test` — Run Vitest unit, API, and evaluator benchmark tests
- `npm run build` — Type-check and build frontend + backend for production
- `npm start` — Start production server
