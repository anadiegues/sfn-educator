// @vitest-environment node
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { SessionMemoryStore } from '../server/agent/memory.js';
import { runDefenseOrchestrator } from '../server/agent/orchestrator.js';
import {
  AGENT_TOOL_DECLARATIONS,
  calculateLiquidityBuffer,
  dispatchAgentTool,
  retrieveSfnRegulation,
} from '../server/agent/tools.js';
import { createApp } from '../server/app.js';
import { PERSONAS } from '../shared/sfnData.js';

describe('Agent Tools, Session Memory, Orchestrator & Telemetry', () => {
  beforeAll(() => {
    process.env.FORCE_DETERMINISTIC_EVAL = 'true';
  });

  it('registers all 3 explicit @google/genai FunctionDeclarations', () => {
    const names = AGENT_TOOL_DECLARATIONS.map((d) => d.name);
    expect(names).toEqual([
      'retrieve_sfn_regulation',
      'calculate_liquidity_buffer',
      'evaluate_pitch_rubric',
    ]);
  });

  it('retrieve_sfn_regulation returns matching BACEN/CMN regulations and GCP controls', () => {
    const res = retrieveSfnRegulation({ topic: '4.893 cloud exit', regulator: 'CMN' });
    expect(res.matchCount).toBeGreaterThanOrEqual(1);
    expect(res.regulations[0].code).toContain('4.893');
    expect(res.regulations[0].gcpControls.length).toBeGreaterThan(0);
  });

  it('calculate_liquidity_buffer computes recommended Selic collateral buffer in BRL', () => {
    const res = calculateLiquidityBuffer({
      peakTps: 1000,
      avgTicketBrl: 100,
      stressWindowMinutes: 10,
      stressMultiplier: 1.5,
    });
    expect(res.grossOutflowBrl).toBe(60_000_000);
    expect(res.recommendedSelicBufferBrl).toBe(90_000_000);
  });

  it('dispatchAgentTool throws on unknown tool name', () => {
    expect(() => dispatchAgentTool('nonexistent_tool', {})).toThrow(/Unknown agent tool/);
  });

  it('SessionMemoryStore tracks multi-turn context and clears cleanly', () => {
    const store = new SessionMemoryStore();
    const session = store.getOrCreate('test-session-1');
    store.appendTurn(session.sessionId, {
      personaId: 'ciso',
      defenseSummary: 'Anchored in southamerica-east1 with Assured Workloads',
      overallScore: 88,
      followUpQuestion: 'How do you test a 30-day exit drill?',
    });

    const ctx = store.formatContextWindow('test-session-1', 'ciso');
    expect(ctx).toContain('Turn 1');
    expect(ctx).toContain('88%');
    expect(store.clear('test-session-1')).toBe(true);
    expect(store.get('test-session-1')).toBeUndefined();
  });

  it('runDefenseOrchestrator preserves multi-turn sessionId and emits structured trace', async () => {
    const store = new SessionMemoryStore();
    const turn1 = await runDefenseOrchestrator({
      personaId: 'treasury',
      defenseText: PERSONAS.treasury.sample,
      memoryStore: store,
    });

    expect(turn1.turnNumber).toBe(1);
    expect(turn1.trace.traceId).toBeTruthy();
    expect(turn1.trace.toolsInvoked).toContain('retrieve_sfn_regulation');
    expect(turn1.trace.toolsInvoked).toContain('evaluate_pitch_rubric');
    expect(turn1.followUpQuestion.length).toBeGreaterThan(15);

    const turn2 = await runDefenseOrchestrator({
      personaId: 'treasury',
      defenseText: `${PERSONAS.treasury.sample} Added anomaly detection guardrails.`,
      sessionId: turn1.sessionId,
      memoryStore: store,
    });

    expect(turn2.sessionId).toBe(turn1.sessionId);
    expect(turn2.turnNumber).toBe(2);
    expect(turn2.historyLength).toBe(2);
  });

  it('exposes /api/sessions/:sessionId and /api/telemetry endpoints', async () => {
    const app = createApp();
    const evalRes = await request(app).post('/api/evaluate').send({
      personaId: 'payments',
      defenseText: PERSONAS.payments.sample,
    });
    expect(evalRes.status).toBe(200);
    const sid = evalRes.body.sessionId as string;

    const sessionRes = await request(app).get(`/api/sessions/${sid}`);
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body.turnCount).toBe(1);

    const telemetryRes = await request(app).get('/api/telemetry');
    expect(telemetryRes.status).toBe(200);
    expect(telemetryRes.body.registeredTools).toContain('retrieve_sfn_regulation');
    expect(telemetryRes.body.totalEvaluations).toBeGreaterThanOrEqual(1);

    const delRes = await request(app).delete(`/api/sessions/${sid}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.cleared).toBe(true);
  });
});
