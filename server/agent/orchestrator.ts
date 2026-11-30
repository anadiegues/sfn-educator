import { GoogleGenAI, type Content } from '@google/genai';
import { z } from 'zod';
import { PERSONAS } from '../../shared/sfnData.js';
import type { EvaluateResponse, PersonaId } from '../../shared/types.js';
import { log } from '../lib/logger.js';
import { evaluateGuardrails, GEMINI_SAFETY_SETTINGS } from './guardrails.js';
import { hitlManager, type HitlConfirmationManager } from './hitl.js';
import { sessionMemory, type PersistentSessionMemoryStore } from './memory.js';
import { routeDefenseRequest } from './router.js';
import { runGcpArchitectAgent, runRegulatoryComplianceAgent } from './specialists.js';
import { AgentTracer } from './telemetry.js';
import { AGENT_TOOL_DECLARATIONS, dispatchAgentTool } from './tools.js';

const GEMINI_TIMEOUT_MS = 14_000;
const MAX_SUPERVISOR_STEPS = 3;

const FinalSynthesisSchema = z.object({
  fsiScore: z.number().min(0).max(100),
  regScore: z.number().min(0).max(100),
  gcpScore: z.number().min(0).max(100),
  debrief: z
    .array(
      z.object({
        category: z.enum(['fsi', 'reg', 'gcp']),
        tone: z.enum(['positive', 'warning', 'neutral']),
        heading: z.string().min(1).max(80),
        detail: z.string().min(1).max(320),
      }),
    )
    .min(1)
    .max(4),
  followUpQuestion: z.string().min(10).max(360),
});

const DEFAULT_FOLLOWUPS: Record<PersonaId, { strong: string; weak: string }> = {
  treasury: {
    strong:
      'Your telemetry pipeline looks solid—how do you prevent false-positive Selic repo triggers during anomalous holiday spikes without incurring excess funding cost?',
    weak:
      'Before we approve this, can you specify how your architecture monitors Conta PI in real time and enforces CMN Res. 4.557 intraday liquidity thresholds?',
  },
  ciso: {
    strong:
      'Good cryptographic posture—walk me through how you would test an actual 30-day exit drill from southamerica-east1 to satisfy our BACEN Res. 4.893 board audit.',
    weak:
      'Our board needs specifics on CMN Res. 4.893: how are ICP-Brasil and CMEK/EKM keys isolated, and what makes our exit strategy portable?',
  },
  fintech: {
    strong:
      'That Apigee + Cloud Spanner migration path works—how do you reconcile daily SCR 3040 credit exposures against escrowed payment float during the dual-run window?',
    weak:
      'We cannot break our mobile app during the IP-to-SCD transition. Which Google Cloud services decouple our existing APIs while automating BACEN SCR 3040?',
  },
  payments: {
    strong:
      'Impressive P0 resilience design—if an entire availability zone in southamerica-east1 degrades during 15,000 TPS Pix peak, how does your Cloud HSM quorum keep mTLS under 1.2s?',
    weak:
      'At 15,000 TPS, latency spikes trigger BACEN fines. How do you cache DICT lookups, guarantee idempotency, and survive an RSFN mTLS certificate failure?',
  },
};

export function isGeminiConfigured(): boolean {
  if (process.env.FORCE_DETERMINISTIC_EVAL === 'true') return false;
  return Boolean(
    process.env.GOOGLE_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_CLOUD_PROJECT,
  );
}

function createGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (apiKey && process.env.GOOGLE_GENAI_USE_VERTEXAI !== 'true') {
    return new GoogleGenAI({ apiKey });
  }
  return new GoogleGenAI({
    vertexai: true,
    project: process.env.GOOGLE_CLOUD_PROJECT,
    location: process.env.GOOGLE_CLOUD_LOCATION || 'global',
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () =>
        reject(new Error(`Gemini supervisor step timed out after ${ms}ms`)),
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

export class GuardrailBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuardrailBlockedError';
  }
}

export interface OrchestratorInput {
  personaId: PersonaId;
  defenseText: string;
  sessionId?: string;
  memoryStore?: PersistentSessionMemoryStore;
  hitl?: HitlConfirmationManager;
}

/**
 * Multi-Agent Supervisor Orchestrator for the Client Defense Simulator.
 *
 * Architecture:
 * 1. Persistent Memory Hydration (SQLite / Firestore).
 * 2. Strategic Model Routing (Fast / Balanced / Deep tiers).
 * 3. Two-Layer Guardrail (Structural PII/injection + Semantic LLM Judge + SafetySettings).
 * 4. Parallel Specialist Sub-Agents (`RegulatoryComplianceAgent` + `GcpArchitectAgent`).
 * 5. Supervisor Synthesis (Gemini function-calling synthesis with deterministic fallback).
 * 6. Explicit Human-in-the-Loop (HITL) Confirmation Hook for high-impact follow-on actions.
 * 7. Non-blocking Async Background Memory Consolidation.
 */
export async function runDefenseOrchestrator(
  input: OrchestratorInput,
): Promise<EvaluateResponse> {
  const store = input.memoryStore ?? sessionMemory;
  const hitl = input.hitl ?? hitlManager;

  // Step 1: Hydrate persistent session state
  const session = await store.getOrCreate(input.sessionId);

  // Step 2: Strategic Model Routing
  const routing = routeDefenseRequest({
    personaId: input.personaId,
    defenseText: input.defenseText,
    priorTurnCount: session.turns.length,
  });

  const tracer = new AgentTracer(session.sessionId, routing);
  const aiClient = isGeminiConfigured() ? createGenAIClient() : null;

  // Step 3: Two-Layer Guardrail (Structural + Semantic)
  const guardrail = await tracer.span(
    'guardrail.two_layer_policy',
    'guardrail',
    `Evaluating structural PII/injection & semantic safety policy using ${routing.guardrailModel}`,
    () =>
      evaluateGuardrails({
        rawText: input.defenseText,
        guardrailModel: routing.guardrailModel,
        aiClient,
      }),
    { personaId: input.personaId, guardrailModel: routing.guardrailModel },
  );

  if (!guardrail.allowed) {
    throw new GuardrailBlockedError(
      guardrail.reason || 'Defense submission blocked by safety & policy guardrail.',
    );
  }

  const sanitized = guardrail.sanitizedText;

  const priorContext = await tracer.span(
    'memory.load_persistent_context',
    'memory',
    'Loading persistent session turns and consolidated long-term memory',
    () => store.formatContextWindow(session.sessionId, input.personaId),
    { priorTurns: session.turns.length, backend: store.backend },
  );

  // Step 4: Parallel Multi-Agent Specialist Delegation
  const [regReport, archReport] = await Promise.all([
    runRegulatoryComplianceAgent({
      personaId: input.personaId,
      sanitizedDefense: sanitized,
      tracer,
    }),
    runGcpArchitectAgent({
      personaId: input.personaId,
      sanitizedDefense: sanitized,
      tracer,
    }),
  ]);

  const persona = PERSONAS[input.personaId];
  let fsiScore = archReport.fsiScore;
  let regScore = archReport.regScore;
  let gcpScore = archReport.gcpScore;
  let overallScore = archReport.overallScore;
  let debrief = archReport.debrief;
  let followUpQuestion =
    overallScore >= 75
      ? DEFAULT_FOLLOWUPS[input.personaId].strong
      : DEFAULT_FOLLOWUPS[input.personaId].weak;
  let mode: 'gemini' | 'deterministic' = 'deterministic';

  // Step 5: Supervisor Synthesis Agent (routed Gemini model)
  if (aiClient) {
    try {
      await tracer.span(
        'agent.supervisor_synthesis',
        'agent',
        `Synthesizing specialist reports with Supervisor Agent (${routing.selectedModel})`,
        async () => {
          const contents: Content[] = [
            {
              role: 'user',
              parts: [
                {
                  text: [
                    'You are the SFN Educator Supervisor Agent synthesizing two specialist sub-agent reports.',
                    'You may invoke any declared tool if additional verification is needed, then return ONLY valid JSON (no markdown fences):',
                    '{"fsiScore":0-100,"regScore":0-100,"gcpScore":0-100,"debrief":[{"category":"fsi|reg|gcp","tone":"positive|warning|neutral","heading":"...","detail":"..."}],"followUpQuestion":"A realistic next-turn executive objection"}',
                    '',
                    `Persona: ${persona.title} (${persona.regBadge})`,
                    `Challenge: ${persona.question}`,
                    `Routing Tier: ${routing.tier} (${routing.rationale})`,
                    `RegulatoryComplianceAgent Report: ${JSON.stringify(regReport)}`,
                    `GcpArchitectAgent Report: ${JSON.stringify(archReport)}`,
                    `Persistent Session & Long-Term Memory:\n${priorContext}`,
                    `Consultant Defense:\n"""\n${sanitized}\n"""`,
                  ].join('\n'),
                },
              ],
            },
          ];

          for (let step = 1; step <= MAX_SUPERVISOR_STEPS; step += 1) {
            const response = await tracer.span(
              `llm.supervisor_step_${step}`,
              'llm',
              `Invoking routed model ${routing.selectedModel} (step ${step})`,
              () =>
                withTimeout(
                  aiClient.models.generateContent({
                    model: routing.selectedModel,
                    contents,
                    config: {
                      temperature: 0.2,
                      safetySettings: GEMINI_SAFETY_SETTINGS,
                      tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
                    },
                  }),
                  GEMINI_TIMEOUT_MS,
                ),
              { step, model: routing.selectedModel, tier: routing.tier },
            );

            if (response.usageMetadata) {
              tracer.addTokenUsage({
                promptTokens: response.usageMetadata.promptTokenCount ?? 0,
                candidatesTokens: response.usageMetadata.candidatesTokenCount ?? 0,
                totalTokens: response.usageMetadata.totalTokenCount ?? 0,
              });
            }

            const functionCalls = response.functionCalls;
            if (functionCalls && functionCalls.length > 0 && step < MAX_SUPERVISOR_STEPS) {
              const modelContent = response.candidates?.[0]?.content;
              if (modelContent) contents.push(modelContent);

              const toolResponseParts = [];
              for (const call of functionCalls) {
                const toolName = call.name ?? 'unknown_tool';
                const toolArgs = (call.args ?? {}) as Record<string, unknown>;
                const toolOutput = await tracer.span(
                  toolName,
                  'tool',
                  `Supervisor invoking tool ${toolName}`,
                  () => dispatchAgentTool(toolName, toolArgs),
                  { step },
                );
                toolResponseParts.push({
                  functionResponse: { name: toolName, response: toolOutput },
                });
              }
              contents.push({ role: 'user', parts: toolResponseParts });
              continue;
            }

            const rawText = (response.text ?? '').trim();
            const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
            const parsed = FinalSynthesisSchema.parse(JSON.parse(cleaned));

            fsiScore = Math.round(parsed.fsiScore);
            regScore = Math.round(parsed.regScore);
            gcpScore = Math.round(parsed.gcpScore);
            overallScore = Math.round((fsiScore + regScore + gcpScore) / 3);
            debrief = parsed.debrief;
            followUpQuestion = parsed.followUpQuestion;
            mode = 'gemini';
            return;
          }

          throw new Error('Supervisor synthesis exhausted steps without valid JSON');
        },
        { model: routing.selectedModel, tier: routing.tier },
      );
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      tracer.recordFallback('llm.supervisor_fallback', reason);
      log('WARNING', 'Supervisor LLM unavailable; using multi-agent specialist synthesis', {
        component: 'orchestrator',
        traceId: tracer.traceId,
        sessionId: session.sessionId,
        error: reason,
      });
    }
  }

  // Step 6: Explicit Human-in-the-Loop (HITL) Confirmation Hook
  const pendingAction = await tracer.span(
    'hitl.propose_confirmation',
    'hitl',
    `Proposing human-in-the-loop confirmation gate for ${input.personaId} follow-on action`,
    () =>
      hitl.proposeAction({
        sessionId: session.sessionId,
        personaId: input.personaId,
        overallScore,
        recommendedControls: regReport.recommendedGcpControls,
      }),
    { personaId: input.personaId },
  );

  // Step 7: Non-blocking Async Background Memory Consolidation
  const nextTurnNumber = session.turns.length + 1;
  const strengths = debrief.filter((d) => d.tone === 'positive').map((d) => d.heading);
  const gaps = debrief.filter((d) => d.tone !== 'positive').map((d) => d.heading);

  await tracer.span(
    'memory.enqueue_async_consolidation',
    'memory',
    'Scheduling asynchronous background persistence and long-term memory consolidation',
    () =>
      store.enqueueAsyncMemoryUpdate({
        sessionId: session.sessionId,
        personaId: input.personaId,
        defenseSummary: sanitized.slice(0, 180),
        overallScore,
        followUpQuestion,
        strengths,
        gaps,
      }),
    { turnNumber: nextTurnNumber, async: true },
  );

  return {
    sessionId: session.sessionId,
    turnNumber: nextTurnNumber,
    historyLength: nextTurnNumber,
    fsiScore,
    regScore,
    gcpScore,
    overallScore,
    mode,
    debrief,
    followUpQuestion,
    pendingAction,
    trace: tracer.finish(mode),
  };
}
