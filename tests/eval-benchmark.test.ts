// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { evaluateDeterministic } from '../server/lib/evaluator.js';
import { PERSONA_ORDER, PERSONAS } from '../shared/sfnData.js';

describe('Client Defense Evaluator Quality Benchmark', () => {
  it.each(PERSONA_ORDER)(
    'scores strong reference defense >= 80 overall for persona: %s',
    (personaId) => {
      const result = evaluateDeterministic(personaId, PERSONAS[personaId].sample);
      expect(result.overallScore).toBeGreaterThanOrEqual(80);
      expect(result.debrief.every((item) => item.tone === 'positive')).toBe(true);
    },
  );

  it.each(PERSONA_ORDER)(
    'scores generic low-signal defense < 60 overall with coaching warnings for persona: %s',
    (personaId) => {
      const result = evaluateDeterministic(
        personaId,
        'We will use modern scalable technology to help your bank grow faster.',
      );
      expect(result.overallScore).toBeLessThan(60);
      expect(result.debrief.some((item) => item.tone === 'warning')).toBe(true);
    },
  );
});
