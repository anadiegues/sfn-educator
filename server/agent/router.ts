import type { PersonaId, RoutingDecision } from '../../shared/types.js';

/**
 * Strategic Model Router:
 * Routes requests dynamically across three Gemini model tiers based on
 * task complexity, turn depth, and persona risk profile:
 * - Fast tier (`gemini-3.5-flash-lite`): semantic guardrails & short triage
 * - Balanced tier (`gemini-4-hydrogen`): specialist sub-agents & standard pitches
 * - Deep reasoning tier (`gemini-4-neon`): multi-turn / S1 / Res. 4.893 synthesis
 */
export function routeDefenseRequest(params: {
  personaId: PersonaId;
  defenseText: string;
  priorTurnCount: number;
}): RoutingDecision {
  const fastModel = process.env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite';
  const balancedModel = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
  const deepModel = process.env.GEMINI_PRO_MODEL || 'gemini-4-neon';

  const charLen = params.defenseText.trim().length;
  const isHighStakesPersona = params.personaId === 'ciso' || params.personaId === 'treasury';

  if (params.priorTurnCount >= 1 || charLen >= 380 || (isHighStakesPersona && charLen >= 180)) {
    return {
      tier: 'deep',
      selectedModel: deepModel,
      guardrailModel: fastModel,
      specialistModel: balancedModel,
      rationale: `Routed to deep reasoning model (${deepModel}) due to ${
        params.priorTurnCount >= 1
          ? `multi-turn depth (turn ${params.priorTurnCount + 1})`
          : isHighStakesPersona
            ? `high-stakes S1/Res. 4.893 persona (${params.personaId})`
            : `detailed technical defense (${charLen} chars)`
      }.`,
    };
  }

  if (charLen < 80) {
    return {
      tier: 'fast',
      selectedModel: fastModel,
      guardrailModel: fastModel,
      specialistModel: balancedModel,
      rationale: `Routed to fast model (${fastModel}) for concise defense triage (${charLen} chars).`,
    };
  }

  return {
    tier: 'balanced',
    selectedModel: balancedModel,
    guardrailModel: fastModel,
    specialistModel: balancedModel,
    rationale: `Routed to balanced model (${balancedModel}) for standard SFN consulting defense.`,
  };
}
