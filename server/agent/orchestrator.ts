import { GoogleGenAI, type Content } from '@google/genai';
import { z } from 'zod';
import { PERSONAS } from '../../shared/sfnData.js';
import type { EvaluateResponse, PersonaId, TokenUsage } from '../../shared/types.js';
import { log } from '../lib/logger.js';
import { sanitizeUserText } from '../lib/sanitize.js';
import { sessionMemory, type SessionMemoryStore } from './memory.js';
import { AgentTracer } from './telemetry.js';
import {
  AGENT_TOOL_DECLARATIONS,
  dispatchAgentTool,
  evaluatePitchRubric,
  retrieveSfnRegulation,
} from './tools.js';

const GEMINI_TIMEOUT_MS = 14_000;
const MAX_REACT_STEPS = 4;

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
        reject(new Error(`Gemini agent step timed out after ${ms}ms`)),
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

export interface OrchestratorInput {
  personaId: PersonaId;
  defenseText: string;
  sessionId?: string;
  memoryStore?: SessionMemoryStore;
}

/**
 * Multi-step ReAct Agent Orchestrator for the Client Defense Simulator.
 *
 * Pipeline:
 * 1. Guardrail: Sanitize PII/secrets via Context Hygiene middleware.
 * 2. Memory: Hydrate sliding-window multi-turn conversation history.
 * 3. ReAct Loop: Invoke Gemini with explicit SFN tools (`retrieve_sfn_regulation`,
 *    `calculate_liquidity_buffer`, `evaluate_pitch_rubric`) via `@google/genai`
 *    function calling, or gracefully degrade to the deterministic multi-step
 *    tool pipeline when GCP credentials are absent.
 * 4. Persistence & Observability: Save turn to session memory and emit structured
 *    Cloud Logging trace with latency and token usage.
 */
export async function runDefenseOrchestrator(
  input: OrchestratorInput,
): Promise<EvaluateResponse> {
  const store = input.memoryStore ?? sessionMemory;
  const session = store.getOrCreate(input.sessionId);
  const model = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
  const tracer = new AgentTracer(session.sessionId, model);

  // Step 1: Context Hygiene Guardrail
  const { sanitized, redactions } = await tracer.span(
    'guardrail.sanitize_pii',
    'guardrail',
    () => sanitizeUserText(input.defenseText),
    { personaId: input.personaId },
  );

  if (redactions > 0) {
    log('INFO', 'Context hygiene redacted PII from defense submission', {
      component: 'orchestrator',
      traceId: tracer.traceId,
      sessionId: session.sessionId,
      redactions,
    });
  }

  // Step 2: Hydrate Multi-Turn Session Memory
  const priorContext = await tracer.span(
    'memory.load_session',
    'memory',
    () => store.formatContextWindow(session.sessionId, input.personaId),
    { priorTurns: session.turns.length },
  );

  const persona = PERSONAS[input.personaId];

  // Step 3: Multi-Step ReAct Tool-Calling Loop (Gemini) with Deterministic Fallback
  if (isGeminiConfigured()) {
    try {
      const ai = createGenAIClient();
      const contents: Content[] = [
        {
          role: 'user',
          parts: [
            {
              text: [
                'You are the SFN Educator Supervisor Agent evaluating a consulting defense for Brazil SFN (Sistema Financeiro Nacional).',
                'First, call the provided tools (`retrieve_sfn_regulation` and `evaluate_pitch_rubric`, plus `calculate_liquidity_buffer` when Treasury/Payments TPS numbers are relevant) to ground your assessment.',
                'Then, once tool outputs are returned, respond with ONLY valid JSON (no markdown fences) matching:',
                '{"fsiScore":0-100,"regScore":0-100,"gcpScore":0-100,"debrief":[{"category":"fsi|reg|gcp","tone":"positive|warning|neutral","heading":"...","detail":"..."}],"followUpQuestion":"A realistic next-turn executive objection referencing their answer"}',
                '',
                `Persona: ${persona.title} (${persona.regBadge})`,
                `Initial Executive Challenge: ${persona.question}`,
                `Required Constraints: ${persona.constraints.join(', ')}`,
                `Prior Session Conversation History:\n${priorContext}`,
                `Current Turn Consultant Defense:\n"""\n${sanitized}\n"""`,
              ].join('\n'),
            },
          ],
        },
      ];

      let cumulativeTokens: TokenUsage = {
        promptTokens: 0,
        candidatesTokens: 0,
        totalTokens: 0,
      };

      for (let step = 1; step <= MAX_REACT_STEPS; step += 1) {
        const response = await tracer.span(
          `llm.react_step_${step}`,
          'llm',
          () =>
            withTimeout(
              ai.models.generateContent({
                model,
                contents,
                config: {
                  temperature: 0.2,
                  tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
                },
              }),
              GEMINI_TIMEOUT_MS,
            ),
          { step, model },
        );

        if (response.usageMetadata) {
          cumulativeTokens = {
            promptTokens:
              cumulativeTokens.promptTokens + (response.usageMetadata.promptTokenCount ?? 0),
            candidatesTokens:
              cumulativeTokens.candidatesTokens +
              (response.usageMetadata.candidatesTokenCount ?? 0),
            totalTokens:
              cumulativeTokens.totalTokens + (response.usageMetadata.totalTokenCount ?? 0),
          };
          tracer.setTokenUsage(cumulativeTokens);
        }

        const functionCalls = response.functionCalls;
        if (functionCalls && functionCalls.length > 0 && step < MAX_REACT_STEPS) {
          // Record model's tool-call turn
          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            contents.push(modelContent);
          }

          // Execute each requested tool with traced spans
          const toolResponseParts = [];
          for (const call of functionCalls) {
            const toolName = call.name ?? 'unknown_tool';
            const toolArgs = (call.args ?? {}) as Record<string, unknown>;
            const toolOutput = await tracer.span(
              toolName,
              'tool',
              () => dispatchAgentTool(toolName, toolArgs),
              { step },
            );
            toolResponseParts.push({
              functionResponse: {
                name: toolName,
                response: toolOutput,
              },
            });
          }

          contents.push({ role: 'user', parts: toolResponseParts });
          continue;
        }

        // Final JSON synthesis
        const rawText = (response.text ?? '').trim();
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        const parsed = FinalSynthesisSchema.parse(JSON.parse(cleaned));

        const fsiScore = Math.round(parsed.fsiScore);
        const regScore = Math.round(parsed.regScore);
        const gcpScore = Math.round(parsed.gcpScore);
        const overallScore = Math.round((fsiScore + regScore + gcpScore) / 3);

        const savedTurn = await tracer.span('memory.save_turn', 'memory', () =>
          store.appendTurn(session.sessionId, {
            personaId: input.personaId,
            defenseSummary: sanitized.slice(0, 180),
            overallScore,
            followUpQuestion: parsed.followUpQuestion,
          }),
        );

        return {
          sessionId: session.sessionId,
          turnNumber: savedTurn.turnNumber,
          historyLength: store.get(session.sessionId)?.turns.length ?? 1,
          fsiScore,
          regScore,
          gcpScore,
          overallScore,
          mode: 'gemini',
          debrief: parsed.debrief,
          followUpQuestion: parsed.followUpQuestion,
          trace: tracer.finish('gemini'),
        };
      }

      throw new Error('ReAct loop exhausted without final JSON synthesis');
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      tracer.recordFallback('llm.react_fallback', reason);
      log('WARNING', 'Gemini orchestrator unavailable; executing deterministic tool pipeline', {
        component: 'orchestrator',
        traceId: tracer.traceId,
        sessionId: session.sessionId,
        error: reason,
      });
    }
  }

  // Deterministic Multi-Step Tool Pipeline (runs locally / offline / on fallback)
  await tracer.span(
    'retrieve_sfn_regulation',
    'tool',
    () => retrieveSfnRegulation({ topic: `${persona.regBadge} ${persona.title}` }),
    { mode: 'deterministic' },
  );

  const rubric = await tracer.span(
    'evaluate_pitch_rubric',
    'tool',
    () => evaluatePitchRubric({ personaId: input.personaId, defenseText: sanitized }),
    { mode: 'deterministic' },
  );

  const followUpQuestion =
    rubric.overallScore >= 75
      ? DEFAULT_FOLLOWUPS[input.personaId].strong
      : DEFAULT_FOLLOWUPS[input.personaId].weak;

  const savedTurn = await tracer.span('memory.save_turn', 'memory', () =>
    store.appendTurn(session.sessionId, {
      personaId: input.personaId,
      defenseSummary: sanitized.slice(0, 180),
      overallScore: rubric.overallScore,
      followUpQuestion,
    }),
  );

  return {
    sessionId: session.sessionId,
    turnNumber: savedTurn.turnNumber,
    historyLength: store.get(session.sessionId)?.turns.length ?? 1,
    fsiScore: rubric.fsiScore,
    regScore: rubric.regScore,
    gcpScore: rubric.gcpScore,
    overallScore: rubric.overallScore,
    mode: 'deterministic',
    debrief: rubric.debrief,
    followUpQuestion,
    trace: tracer.finish('deterministic'),
  };
}
