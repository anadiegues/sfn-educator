# SFN Educator — GCC FSI Industry Academy & Client Defense Simulator

An interactive learning and client-simulation platform for Financial Services Industry (FSI) consulting teams operating in Brazil's National Financial System (*Sistema Financeiro Nacional — SFN*), built following **Spec-Driven Production-Grade Development (SDD)** best practices.

## Features

- **Page 1 — SFN Knowledge & Architecture Engine**
  - Three architectural pillars: **Multibanking Architecture** (S1–S5, Res. 4.553), **Capital Markets** (B3, SELIC vs. Cetip, CVM Res. 175, DVP), and **Payments & Open Finance** (SPB, RSFN, SPI/DICT, Pix vs. Zelle).
  - Concept Reader with Bank vs. Fintech Dichotomy callouts and interactive Audio Briefing playback (Web Speech API synthesis + animated equalizer).
  - Interactive 5-node SVG Clearing & Architecture Flow diagrams with step-by-step animation and telemetry.
  - 3D Flip Flashcards covering regulatory triggers and consulting gotchas.
  - Scenario-based Quick Knowledge Checks with instant compliance rationale.
- **Page 2 — FSI Client Defense & Consulting Simulator**
  - Four executive stakeholder personas: **S1 Bank Treasury Director**, **Tier-1 Bank CISO**, **Fintech CTO**, and **Head of Payments**.
  - Backend `/api/evaluate` powered by **Gemini (`@google/genai` on Vertex AI / Agent Platform)** with automatic graceful fallback to deterministic rubric scoring when GCP credentials are absent.
  - **Context Hygiene middleware** that redacts PII (emails, CPF/CNPJ, API keys) before LLM calls or Cloud Logging.

## Project Structure (Spec-Driven)

```text
sfn-educator/
├── specs/sfn-educator.spec.md      # Hybrid Markdown + YAML + Gherkin specification
├── AGENTS.md                       # Shared multi-tool agent instructions
├── .gemini/GEMINI.md               # Project-specific Gemini/Antigravity DNA
├── .agent/skills/                  # Workspace engineering skills (docs-maintenance, code-review)
├── shared/                         # Shared SFN domain types, pillars, and simulator personas
├── src/                            # React 19 + TypeScript + Tailwind CSS frontend
├── server/                         # Express 5 API, Gemini evaluator, PII sanitizer, structured logger
├── tests/                          # Vitest unit, API integration, and evaluator benchmark tests
└── Dockerfile                      # Multi-stage non-root Cloud Run container
```

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8080/api/health`

## Testing & Verification

```bash
npm test
npm run build
```

## Deployment (Google Cloud Run)

Target GCP project: `ge-demos`, region: `us-east1`.

```bash
gcloud run deploy sfn-educator \
  --source . \
  --project ge-demos \
  --region us-east1 \
  --set-env-vars GOOGLE_CLOUD_PROJECT=ge-demos,GOOGLE_CLOUD_LOCATION=global,GOOGLE_GENAI_USE_VERTEXAI=true,GEMINI_MODEL=gemini-4-hydrogen \
  --allow-unauthenticated \
  --quiet
```
