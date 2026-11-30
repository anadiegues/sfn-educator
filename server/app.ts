import express, { type Express, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { sessionMemory } from './agent/memory.js';
import { getTelemetryStats } from './agent/telemetry.js';
import { AGENT_TOOL_DECLARATIONS } from './agent/tools.js';
import { evaluateDefense, isGeminiConfigured } from './lib/evaluator.js';
import { log } from './lib/logger.js';

const EvaluateBodySchema = z.object({
  personaId: z.enum(['treasury', 'ciso', 'fintech', 'payments']),
  defenseText: z.string().trim().min(1, 'Defense text is required').max(8000),
  sessionId: z.string().trim().min(1).max(128).optional(),
});

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Request telemetry middleware
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api')) {
        log('INFO', `${req.method} ${req.path} ${res.statusCode}`, {
          component: 'http',
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
        });
      }
    });
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'sfn-educator',
      evaluatorMode: isGeminiConfigured() ? 'gemini' : 'deterministic',
      registeredTools: AGENT_TOOL_DECLARATIONS.map((t) => t.name),
      activeSessions: sessionMemory.getActiveSessionCount(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/telemetry', (_req: Request, res: Response) => {
    res.json({
      service: 'sfn-educator',
      activeSessions: sessionMemory.getActiveSessionCount(),
      registeredTools: AGENT_TOOL_DECLARATIONS.map((t) => t.name),
      ...getTelemetryStats(),
    });
  });

  app.get('/api/sessions/:sessionId', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId);
    const session = sessionMemory.get(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({
      sessionId: session.sessionId,
      turnCount: session.turns.length,
      turns: session.turns,
    });
  });

  app.delete('/api/sessions/:sessionId', (req: Request, res: Response) => {
    const sessionId = String(req.params.sessionId);
    const deleted = sessionMemory.clear(sessionId);
    res.json({ sessionId, cleared: deleted });
  });

  app.post('/api/evaluate', async (req: Request, res: Response) => {
    const parsed = EvaluateBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid evaluation request',
        details: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }

    try {
      const result = await evaluateDefense(
        parsed.data.personaId,
        parsed.data.defenseText,
        parsed.data.sessionId,
      );
      res.json(result);
    } catch (err) {
      log('ERROR', 'Unhandled error in /api/evaluate', {
        component: 'api',
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Evaluation failed' });
    }
  });

  // Serve built Vite SPA in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
