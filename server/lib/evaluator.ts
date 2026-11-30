import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { PERSONAS } from '../../shared/sfnData.js';
import type { DebriefItem, EvaluateResponse, PersonaId } from '../../shared/types.js';
import { log } from './logger.js';
import { sanitizeUserText } from './sanitize.js';

const GEMINI_TIMEOUT_MS = 12_000;

const GeminiEvalSchema = z.object({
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
});

/**
 * Deterministic rubric evaluator used as offline/local engine and
 * automatic resilience fallback if Gemini is unavailable or times out.
 */
export function evaluateDeterministic(
  personaId: PersonaId,
  defenseText: string,
): EvaluateResponse {
  const persona = PERSONAS[personaId];
  const normalized = defenseText.trim().toLowerCase();

  const scoreCategory = (keywords: string[]): number => {
    if (!normalized) return 18;
    let hits = 0;
    for (const kw of keywords) {
      if (normalized.includes(kw)) hits += 1;
    }
    const ratio = hits / Math.min(keywords.length, 5);
    return Math.min(98, Math.max(32, Math.round(30 + ratio * 68)));
  };

  const fsiScore = scoreCategory(persona.keywords.fsi);
  const regScore = scoreCategory(persona.keywords.reg);
  const gcpScore = scoreCategory(persona.keywords.gcp);
  const overallScore = Math.round((fsiScore + regScore + gcpScore) / 3);

  const debrief: DebriefItem[] = [
    fsiScore >= 75
      ? {
          category: 'fsi',
          tone: 'positive',
          heading: 'Strong FSI Mechanics',
          detail: `Accurately addressed ${persona.constraints[0]} and core banking operational realities.`,
        }
      : {
          category: 'fsi',
          tone: 'warning',
          heading: 'Deepen FSI Context',
          detail: `Explicitly address ${persona.constraints[0]} and ${persona.constraints[1]} to establish executive credibility.`,
        },
    regScore >= 75
      ? {
          category: 'reg',
          tone: 'positive',
          heading: 'Regulatory Precision',
          detail: `Properly anchored the pitch in ${persona.regBadge} compliance boundaries.`,
        }
      : {
          category: 'reg',
          tone: 'warning',
          heading: 'Missed Regulatory Nuance',
          detail: `Cite ${persona.regBadge} directly and explain how auditability is enforced.`,
        },
    gcpScore >= 75
      ? {
          category: 'gcp',
          tone: 'positive',
          heading: 'GCP Architecture Fit',
          detail:
            'Clear mapping to Cloud Spanner, GKE, BigQuery, and Google Cloud security controls.',
        }
      : {
          category: 'gcp',
          tone: 'neutral',
          heading: 'Stronger GCP Mapping',
          detail:
            'Name specific products (e.g., Cloud Spanner for zero-RPO, Assured Workloads, Cloud HSM, or BigQuery) rather than generic cloud terms.',
        },
  ];

  return {
    fsiScore,
    regScore,
    gcpScore,
    overallScore,
    mode: 'deterministic',
    debrief,
  };
}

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

/**
 * Evaluates a consultant's executive defense using Gemini via @google/genai,
 * with Context Hygiene PII redaction, strict JSON schema validation,
 * timeout protection, and automatic deterministic fallback.
 */
export async function evaluateDefense(
  personaId: PersonaId,
  rawDefenseText: string,
): Promise<EvaluateResponse> {
  const startedAt = Date.now();
  const { sanitized, redactions } = sanitizeUserText(rawDefenseText);

  if (redactions > 0) {
    log('INFO', 'Context hygiene redacted PII from defense submission', {
      component: 'evaluator',
      personaId,
      redactions,
    });
  }

  if (!isGeminiConfigured()) {
    return evaluateDeterministic(personaId, sanitized);
  }

  const persona = PERSONAS[personaId];
  const model = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

  const prompt = [
    'You are an executive Financial Services Industry (FSI) Partner & Google Cloud Chief Architect evaluating a consultant defense for Brazil SFN (Sistema Financeiro Nacional).',
    `Stakeholder Persona: ${persona.title} (${persona.regBadge})`,
    `Executive Challenge: ${persona.question}`,
    `Required Constraints: ${persona.constraints.join(', ')}`,
    'Score the consultant response from 0 to 100 on three axes:',
    '1. fsiScore: Accuracy on Brazilian FSI/SFN banking mechanics.',
    '2. regScore: Precision on BACEN/CVM regulatory compliance & auditability.',
    '3. gcpScore: Specificity and architectural correctness of Google Cloud product mapping.',
    'Return ONLY valid JSON matching this exact shape (no markdown fences):',
    '{"fsiScore":85,"regScore":80,"gcpScore":90,"debrief":[{"category":"fsi","tone":"positive","heading":"...","detail":"..."},{"category":"reg","tone":"warning","heading":"...","detail":"..."},{"category":"gcp","tone":"positive","heading":"...","detail":"..."}]}',
    `Consultant Defense:\n"""\n${sanitized}\n"""`,
  ].join('\n');

  try {
    const ai = createGenAIClient();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(new Error('Gemini evaluation timed out')),
        );
      }),
    ]).finally(() => clearTimeout(timeout));

    const text = response.text?.trim() ?? '';
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = GeminiEvalSchema.parse(JSON.parse(cleaned));

    const fsiScore = Math.round(parsed.fsiScore);
    const regScore = Math.round(parsed.regScore);
    const gcpScore = Math.round(parsed.gcpScore);
    const overallScore = Math.round((fsiScore + regScore + gcpScore) / 3);

    log('INFO', 'Gemini defense evaluation succeeded', {
      component: 'evaluator',
      personaId,
      model,
      overallScore,
      durationMs: Date.now() - startedAt,
    });

    return {
      fsiScore,
      regScore,
      gcpScore,
      overallScore,
      mode: 'gemini',
      debrief: parsed.debrief,
    };
  } catch (err) {
    log('WARNING', 'Gemini evaluation unavailable; falling back to deterministic rubric', {
      component: 'evaluator',
      personaId,
      model,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - startedAt,
    });
    return evaluateDeterministic(personaId, sanitized);
  }
}
