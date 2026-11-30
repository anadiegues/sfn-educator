# GEMINI.md — Project DNA (SFN Educator)

Inherits `AGENTS.md`. Google-specific project conventions:

- **Unified GenAI SDK:** Use `@google/genai` exclusively. Never import legacy `@google-cloud/vertexai` or `@google/generative-ai`.
- **Model Configuration:** Default to `gemini-4-hydrogen` via `GEMINI_MODEL` environment variable. Initialize via environment variables (`GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION=global`, `GOOGLE_GENAI_USE_VERTEXAI=true`).
- **Structured Logging:** Emit Google Cloud Logging-compatible JSON (`severity`, `message`, `component`, `durationMs`) to `stdout`/`stderr`.
- **Deployment Target:** GCP project `ge-demos`, Cloud Run region `us-east1`, service name `sfn-educator`.
- **Workspace Skills:** Check `.agent/skills/` for project-specific workflows (`docs-maintenance`, `code-review`).
