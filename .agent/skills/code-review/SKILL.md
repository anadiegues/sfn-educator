---
name: code-review
description: Perform a structured security, logic, context-hygiene, and FSI accuracy review on diffs or PRs.
---

# Code Review Skill

Review changes against four strict criteria:

1. **Critical Vulnerabilities & Context Hygiene:**
   - No hardcoded API keys, credentials, or PII.
   - All user inputs sent to LLMs or logs pass through `server/lib/sanitize.ts`.
   - No unsafe `innerHTML` / XSS sinks.
2. **Logic, Resilience & Cloud Run Readiness:**
   - Server binds to `0.0.0.0:$PORT`.
   - Gemini evaluator enforces timeout and falls back cleanly to deterministic scoring.
3. **Spec & Test Coverage:**
   - Every new behavior maps to a Gherkin scenario in `specs/sfn-educator.spec.md`.
   - Unit, API, and evaluation tests pass (`npm test`).
4. **FSI Domain Accuracy:**
   - BACEN (Res. 4.553, 4.557, 4.893, SPI/DICT/RSFN), CVM (Res. 175), SELIC vs. Cetip terminology remains accurate.

## Output Format
- **Description:** Summary of the change.
- **Critical:** Stop-ship issues.
- **Warnings:** Code smells or edge cases.
- **Best Practices:** Targeted refactoring suggestions.
- **Verdict:** `LGTM` or `CHANGES REQUESTED`.
