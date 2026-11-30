// @vitest-environment node
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { PERSONAS } from '../shared/sfnData.js';

describe('SFN Educator API Contract (BDD Scenarios)', () => {
  beforeAll(() => {
    process.env.FORCE_DETERMINISTIC_EVAL = 'true';
  });

  const app = createApp();

  it('GET /api/health returns service status and evaluator mode', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('sfn-educator');
    expect(['gemini', 'deterministic']).toContain(res.body.evaluatorMode);
  });

  it('POST /api/evaluate scores a strong CISO defense >= 75', async () => {
    const res = await request(app).post('/api/evaluate').send({
      personaId: 'ciso',
      defenseText: PERSONAS.ciso.sample,
    });

    expect(res.status).toBe(200);
    expect(res.body.fsiScore).toBeGreaterThanOrEqual(75);
    expect(res.body.regScore).toBeGreaterThanOrEqual(75);
    expect(res.body.gcpScore).toBeGreaterThanOrEqual(75);
    expect(res.body.overallScore).toBeGreaterThanOrEqual(75);
    expect(res.body.debrief).toHaveLength(3);
  });

  it('POST /api/evaluate succeeds while masking PII in defense text', async () => {
    const res = await request(app)
      .post('/api/evaluate')
      .send({
        personaId: 'treasury',
        defenseText:
          'Email director@bank.com.br (CPF 123.456.789-00) about Conta PI, Selic, LCR, BACEN Res. 4.557, BigQuery, Pub/Sub, and Cloud Spanner.',
      });

    expect(res.status).toBe(200);
    expect(res.body.overallScore).toBeGreaterThanOrEqual(60);
  });

  it('POST /api/evaluate rejects unknown personaId with HTTP 400', async () => {
    const res = await request(app).post('/api/evaluate').send({
      personaId: 'unknown',
      defenseText: 'Some defense text',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid evaluation request');
  });

  it('POST /api/evaluate rejects empty defenseText with HTTP 400', async () => {
    const res = await request(app).post('/api/evaluate').send({
      personaId: 'payments',
      defenseText: '   ',
    });

    expect(res.status).toBe(400);
  });
});
