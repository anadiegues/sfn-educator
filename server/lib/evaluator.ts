import type { EvaluateResponse, PersonaId } from '../../shared/types.js';
import {
  isGeminiConfigured,
  runDefenseOrchestrator,
} from '../agent/orchestrator.js';
import { evaluatePitchRubric } from '../agent/tools.js';

export { isGeminiConfigured };

/**
 * Deterministic rubric evaluator wrapper kept for direct unit & benchmark tests.
 */
export function evaluateDeterministic(
  personaId: PersonaId,
  defenseText: string,
): Pick<EvaluateResponse, 'fsiScore' | 'regScore' | 'gcpScore' | 'overallScore' | 'mode' | 'debrief'> {
  const result = evaluatePitchRubric({ personaId, defenseText });
  return {
    fsiScore: result.fsiScore,
    regScore: result.regScore,
    gcpScore: result.gcpScore,
    overallScore: result.overallScore,
    mode: 'deterministic',
    debrief: result.debrief,
  };
}

/**
 * Evaluates a consultant's executive defense via the multi-step ReAct orchestrator
 * with session memory, explicit SFN tools, and structured tracing.
 */
export async function evaluateDefense(
  personaId: PersonaId,
  rawDefenseText: string,
  sessionId?: string,
): Promise<EvaluateResponse> {
  return runDefenseOrchestrator({
    personaId,
    defenseText: rawDefenseText,
    sessionId,
  });
}
