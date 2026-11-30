# SFN Educator — GCC FSI Industry Academy & Client Defense Simulator

[![CI & Container Verification](https://github.com/anadiegues/sfn-educator/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/anadiegues/sfn-educator/actions/workflows/ci-deploy.yml)

**Live Demo (Cloud Run `us-east1`):** https://sfn-educator-113239597721.us-east1.run.app/

## Problem Statement

> "Consultants and engineers supporting Brazilian Financial Services (SFN) face steep learning curves on complex regulatory frameworks (BACEN, CMN, CVM) and clearing architectures (SPB, RSFN, SPI/Pix). Traditional training relies on static, disconnected documentation with zero practical consulting simulation."

## Solution Statement

> "I developed the SFN Educator & Simulation Engine, an enterprise agentic platform built with Google Cloud (`@google/genai` on Vertex AI / Agent Platform) and Gemini. It combines a structured SFN curriculum with interactive clearing flow visualizers and an autonomous multi-turn Client Defense Simulator that dynamically evaluates consultants' architectural pitches against real-world regulatory constraints using explicit FSI tools, session memory, and structured Cloud Logging traces."

---

## Architecture Overview

```mermaid
flowchart LR
  UI["React 19 Web UI\n(Knowledge Engine + Defense Simulator)"] -->|POST /api/evaluate\nsessionId + defenseText| API["Express 5 API\n(Zod Validation)"]
  API --> Guard["Context Hygiene\n(PII/Secret Redaction)"]
  Guard --> Orch["ReAct Agent Orchestrator\n(server/agent/orchestrator.ts)"]
  Orch <--> Mem["Sliding-Window Session Memory\n(server/agent/memory.ts)"]
  Orch <--> Gemini["Gemini (gemini-4-hydrogen)\n@google/genai Function Calling"]
  Orch --> Tools["Explicit FSI Tools\n• retrieve_sfn_regulation\n• calculate_liquidity_buffer\n• evaluate_pitch_rubric"]
  Orch --> Trace["AgentTracer Telemetry\n(Cloud Logging Structured JSON)"]
```

---

## Alignment with the 5 Production Agent Criteria

| Criterion | Implementation in This Repository |
| --- | --- |
| **1. Tool & Interface Design** | Explicit `@google/genai` `FunctionDeclaration` schemas & Zod-validated tools in `server/agent/tools.ts` (`retrieve_sfn_regulation`, `calculate_liquidity_buffer`, `evaluate_pitch_rubric`) paired with a React 19 + Tailwind CSS web UI. |
| **2. Context & Memory** | Persistent SQLite (`node:sqlite`) + optional Google Cloud Firestore (`@google-cloud/firestore`) store in `server/agent/memory.ts` with sliding-window compaction and a non-blocking **async background worker** (`enqueueAsyncMemoryUpdate`) that persists turns and consolidates long-term memory outside the HTTP request path. |
| **3. Orchestration & Logic** | **Multi-Agent Supervisor + Parallel Specialists** (`server/agent/orchestrator.ts`, `server/agent/specialists.ts`: `RegulatoryComplianceAgent` + `GcpArchitectAgent`), **Strategic Model Routing** (`server/agent/router.ts`: fast `gemini-3.5-flash-lite` / balanced `gemini-4-hydrogen` / deep `gemini-4-neon`), **Two-Layer Structural + Semantic Guardrails** (`server/agent/guardrails.ts` with `@google/genai` `safetySettings`), and explicit **Human-in-the-Loop (HITL) Confirmation Hooks** (`server/agent/hitl.ts`, `POST /api/actions/:confirmationId/confirm`, and UI Approve/Reject gate). |
| **4. Observability & Tracing** | Dedicated **`pino`** structured JSON logging (`server/lib/logger.ts`) + real **OpenTelemetry SDK** (`@opentelemetry/api` & `@opentelemetry/sdk-trace-base` in `server/agent/telemetry.ts`) with explicit **`INTENT_BEFORE_ACTION` logging** before every tool/agent/HITL call, outcome spans, latency, token usage, and regex PII scrubbing. |
| **5. Infrastructure & CI/CD** | Multi-stage non-root `Dockerfile` (`node:22-slim`), `cloudbuild.yaml`, `.github/workflows/ci-deploy.yml`, `deploy.sh`, and Spec-Driven docs (`specs/sfn-educator.spec.md`, `AGENTS.md`, `.agent/skills/`). |

---

## Project Structure

```text
sfn-educator/
├── .github/workflows/ci-deploy.yml  # GitHub Actions CI (typecheck, tests, build, Docker)
├── cloudbuild.yaml                  # Cloud Build CI/CD pipeline -> Cloud Run (us-east1)
├── deploy.sh                        # One-command Cloud Run deployment script
├── Dockerfile                       # Multi-stage non-root Node 22 container
├── specs/sfn-educator.spec.md       # Hybrid Markdown + YAML + Gherkin specification
├── AGENTS.md                        # Engineering constitution for AI agents
├── .gemini/GEMINI.md                # Google-specific project DNA
├── .agent/skills/                   # Workspace skills (docs-maintenance, code-review)
├── shared/                          # Shared SFN domain types, 3 pillars, 4 personas
├── src/                             # React 19 + TypeScript + Tailwind CSS frontend
├── server/
│   ├── app.ts                       # Express 5 routes (/api/health, /api/evaluate, /api/sessions, /api/telemetry)
│   ├── index.ts                     # Cloud Run entry point (0.0.0.0:$PORT)
│   ├── agent/
│   │   ├── orchestrator.ts          # Multi-step ReAct tool-calling loop + fallback
│   │   ├── tools.ts                 # Explicit @google/genai FunctionDeclarations + Zod tools
│   │   ├── memory.ts                # Sliding-window multi-turn session memory store
│   │   └── telemetry.ts             # AgentTracer (traceId, spans, latency, token usage)
│   └── lib/
│       ├── sanitize.ts              # Context Hygiene PII & secret redaction middleware
│       ├── logger.ts                # Cloud Logging structured JSON logger
│       └── evaluator.ts             # Orchestrator facade
└── tests/                           # Vitest unit, tool, memory, API, UI, and eval benchmarks
```

---

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

- Frontend: `http://localhost:5173`
- Health: `http://localhost:8080/api/health`
- Telemetry: `http://localhost:8080/api/telemetry`

## Testing & Verification

```bash
npm test
npm run build
```

## Deployment (Google Cloud Run)

```bash
./deploy.sh ge-demos-492017 us-east1
```

Or via Cloud Build CI/CD:

```bash
gcloud builds submit --config cloudbuild.yaml --project ge-demos-492017
```
