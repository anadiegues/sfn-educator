# SFN Educator — GCC FSI Industry Academy & Client Defense Simulator

## 1. Background & Purpose

**SFN Educator** (GCC FSI Academy) is an interactive learning and client-simulation platform for Financial Services Industry (FSI) consulting teams working in Brazil's National Financial System (*Sistema Financeiro Nacional — SFN*).

It bridges two core needs:
1. **SFN Knowledge & Architecture Engine (Page 1):** Deep technical briefings across three pillars (**Multibanking Architecture**, **Capital Markets**, and **Payments & Open Finance**), paired with interactive SVG flow animations, 3D consulting flashcards, scenario quizzes, and audio briefing controls.
2. **Client Defense & Consulting Simulator (Page 2):** Realistic executive stakeholder challenges (**S1 Bank Treasury Director**, **Tier-1 Bank CISO**, **Fintech CTO**, **Head of Payments**) evaluated against FSI domain accuracy, BACEN/CVM regulatory compliance, and Google Cloud architecture mapping.

---

## 2. Technical Architecture & Pinned Stack

```yaml
stack:
  runtime:
    node: "22.x"
    typescript: "5.8.x"
  frontend:
    framework: "react@19.1.0"
    bundler: "vite@6.2.5"
    styling: "tailwindcss@3.4.17"
    icons: "lucide-react@0.487.0"
  backend:
    framework: "express@5.1.0"
    genai_sdk: "@google/genai@1.0.0"
    validation: "zod@3.24.2"
    logging: "structured-json-stdout"
  testing:
    runner: "vitest@3.1.1"
    http: "supertest@7.1.0"
    dom: "@testing-library/react@16.3.0"
  deployment:
    platform: "Google Cloud Run"
    gcp_project: "ge-demos"
    region: "us-east1"
    container_port_env: "PORT"
    bind_host: "0.0.0.0"
```

---

## 3. Data & API Contracts

```yaml
api:
  base_path: "/api"
  endpoints:
    - method: GET
      path: /api/health
      response_200:
        status: "ok"
        service: "sfn-educator"
        evaluatorMode: "gemini | deterministic"
        timestamp: "ISO-8601"
    - method: POST
      path: /api/evaluate
      request_body:
        personaId: "treasury | ciso | fintech | payments"
        defenseText: "string (min 1, max 8000)"
        sessionId: "optional string (multi-turn session memory)"
      response_200:
        sessionId: "uuid"
        turnNumber: "integer (>=1)"
        historyLength: "integer (>=1)"
        fsiScore: "integer (0..100)"
        regScore: "integer (0..100)"
        gcpScore: "integer (0..100)"
        overallScore: "integer (0..100)"
        mode: "gemini | deterministic"
        followUpQuestion: "string"
        debrief:
          - category: "fsi | reg | gcp"
            tone: "positive | warning | neutral"
            heading: "string"
            detail: "string"
        trace:
          traceId: "uuid"
          model: "string"
          totalDurationMs: "integer"
          toolsInvoked: "string[]"
          tokenUsage: "optional { promptTokens, candidatesTokens, totalTokens }"
          spans: "TraceSpan[]"
    - method: GET
      path: /api/sessions/:sessionId
      response_200:
        sessionId: "string"
        turnCount: "integer"
        turns: "SessionTurn[]"
    - method: DELETE
      path: /api/sessions/:sessionId
      response_200:
        sessionId: "string"
        cleared: "boolean"
    - method: GET
      path: /api/telemetry
      response_200:
        service: "sfn-educator"
        activeSessions: "integer"
        registeredTools: "string[]"
        totalEvaluations: "integer"
        totalToolCalls: "integer"
        avgDurationMs: "integer"
      response_400:
        error: "string"
        details: "array"
```

---

## 4. Security, Guardrails & Context Hygiene

```yaml
guardrails:
  context_hygiene:
    pii_redaction:
      - emails -> "[REDACTED_EMAIL]"
      - cpf_cnpj -> "[REDACTED_TAX_ID]"
      - api_keys_tokens -> "[REDACTED_SECRET]"
    input_limits:
      max_defense_chars: 8000
      request_body_limit: "64kb"
  observability:
    log_format: "Cloud Logging structured JSON (severity, message, trace, durationMs)"
    log_sanitization: "Never log raw unmasked PII or credentials"
  resilience:
    gemini_timeout_ms: 12000
    fallback_policy: "Gracefully degrade to deterministic rubric evaluator on timeout or missing ADC"
```

---

## 5. Behavior-Driven Acceptance Scenarios (Gherkin)

### Feature: SFN Knowledge Engine (Page 1)

```gherkin
Scenario: Switching between SFN Architecture Pillars
  Given the user is on Page 1 ("SFN Knowledge Engine")
  When the user clicks the "Payments & Open Finance" pillar tab
  Then the Concept Reader displays "Payments & Open Finance: SPB, RSFN, SPI/DICT & Pix"
  And the SVG diagram renders the 5-node Pix clearing flow (Payer App -> DICT -> RSFN -> SPI BACEN -> Acquirer)
  And the step telemetry resets to "STEP 0 / 5"

Scenario: Stepping through the interactive clearing diagram
  Given the user is viewing the "Multibanking Architecture" pillar
  When the user clicks node 3 ("Cloud Spanner") in the SVG diagram
  Then the telemetry badge updates to "STEP 3 / 5"
  And the telemetry metric displays "RPO = 0"

Scenario: Completing a scenario quiz with instant compliance rationale
  Given the user selects the "Quick Knowledge Check" tab
  When the user selects the correct answer for Question 1
  Then the score pill increments to "Score: 1 / 3"
  And the rationale panel displays "Correct:" with the regulatory explanation
```

### Feature: Client Defense Simulator (Page 2)

```gherkin
Scenario: Evaluating a strong executive defense via API
  Given the user is on Page 2 ("Client Defense Simulator")
  And the "Tier-1 Bank CISO" persona is selected
  When the user inserts a strong draft referencing "BACEN Res. 4.893", "Assured Workloads", "Cloud HSM", and "GKE"
  And clicks "Evaluate Defense"
  Then POST /api/evaluate returns HTTP 200 with fsiScore, regScore, gcpScore, and overallScore >= 75
  And the Evaluation Scorecard animates all three metric bars and displays Coach's Debrief items

Scenario: Context hygiene redacts PII before LLM evaluation and logging
  Given a defense submission contains an email "director@bank.com.br" or CPF "123.456.789-00"
  When POST /api/evaluate processes the payload
  Then the sanitizer masks PII before sending context to Gemini or writing structured logs
  And the evaluation still succeeds without leaking PII

Scenario: Invalid payload is rejected cleanly
  Given a client sends POST /api/evaluate with an unknown personaId "unknown"
  When the Express validation middleware validates the body
  Then the API responds with HTTP 400 and a structured validation error
```
