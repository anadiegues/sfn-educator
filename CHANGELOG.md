# Changelog

All notable changes to **SFN Educator** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.1] - 2026-11-30

### Fixed
- Switched `Dockerfile` base image from `node:22-alpine` to `node:22-slim` and replaced `npm ci` with `npm install --no-audit --no-fund` to avoid npm 10 `Exit handler never called!` failures on Cloud Build when building with a macOS npm 11 lockfile.

## [1.0.0] - 2026-11-30

### Added
- Spec-Driven Development foundation (`specs/sfn-educator.spec.md`, `AGENTS.md`, `.gemini/GEMINI.md`, `.agent/skills/`).
- Full-stack React 19 + TypeScript + Tailwind CSS frontend preserving the GCC FSI Academy design system.
- Page 1: SFN Knowledge Engine (3 pillars, interactive SVG flow diagrams, 3D flashcards, quizzes, Web Speech audio briefing).
- Page 2: Client Defense Simulator (4 executive personas, live evaluation scorecard, Coach's Debrief).
- Express 5 backend with `/api/health` and `/api/evaluate` powered by `@google/genai` (Vertex AI) with deterministic fallback.
- Context Hygiene middleware (`server/lib/sanitize.ts`) for PII redaction and Cloud Logging structured JSON logger.
- Vitest unit, API integration, and evaluation benchmark test suite.
- Multi-stage non-root `Dockerfile` ready for Google Cloud Run (`ge-demos` / `us-east1`).
