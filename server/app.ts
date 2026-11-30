import express, { type Express, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { evaluateDefense, isGeminiConfigured } from './lib/evaluator.js';
import { log } from './lib/logger.js';

const EvaluateBodySchema = z.object({
  personaId: z.enum(['treasury', 'ciso', 'fintech', 'payments']),
  defenseText: z.string().trim().min(1, 'Defense text is required').max(8000),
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
      timestamp: new Date().toISOString(),
    });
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
      const result = await evaluateDefense(parsed.data.personaId, parsed.data.defenseText);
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
