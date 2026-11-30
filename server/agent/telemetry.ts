import crypto from 'node:crypto';
import type { ExecutionTrace, TokenUsage, TraceSpan } from '../../shared/types.js';
import { log } from '../lib/logger.js';

export interface TelemetryStats {
  totalEvaluations: number;
  geminiEvaluations: number;
  deterministicEvaluations: number;
  totalToolCalls: number;
  avgDurationMs: number;
}

const stats = {
  totalEvaluations: 0,
  geminiEvaluations: 0,
  deterministicEvaluations: 0,
  totalToolCalls: 0,
  totalDurationMs: 0,
};

/**
 * Structured tracer for multi-step agent execution.
 * Records per-span latency, tool invocations, token usage, and emits
 * Google Cloud Logging-compatible structured JSON entries.
 */
export class AgentTracer {
  readonly traceId: string;
  private readonly startedAt: number;
  private readonly spans: TraceSpan[] = [];
  private readonly toolsInvoked: string[] = [];
  private tokenUsage?: TokenUsage;

  constructor(private readonly sessionId: string, private readonly model: string) {
    this.traceId = crypto.randomUUID();
    this.startedAt = Date.now();
  }

  /**
   * Executes a synchronous or asynchronous step and records a timed trace span.
   */
  async span<T>(
    name: string,
    kind: TraceSpan['kind'],
    fn: () => Promise<T> | T,
    attributes?: Record<string, string | number | boolean>,
  ): Promise<T> {
    const start = Date.now();
    try {
      const result = await fn();
      const durationMs = Date.now() - start;
      this.spans.push({ name, kind, durationMs, status: 'ok', attributes });
      if (kind === 'tool') {
        this.toolsInvoked.push(name);
        stats.totalToolCalls += 1;
      }
      log('INFO', `Span completed: ${name}`, {
        component: 'telemetry',
        traceId: this.traceId,
        sessionId: this.sessionId,
        spanName: name,
        spanKind: kind,
        durationMs,
        ...attributes,
      });
      return result;
    } catch (err) {
      const durationMs = Date.now() - start;
      this.spans.push({ name, kind, durationMs, status: 'error', attributes });
      log('ERROR', `Span failed: ${name}`, {
        component: 'telemetry',
        traceId: this.traceId,
        sessionId: this.sessionId,
        spanName: name,
        spanKind: kind,
        durationMs,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  recordFallback(name: string, reason: string): void {
    this.spans.push({
      name,
      kind: 'llm',
      durationMs: 0,
      status: 'fallback',
      attributes: { reason },
    });
  }

  setTokenUsage(usage?: TokenUsage): void {
    if (usage) {
      this.tokenUsage = usage;
    }
  }

  finish(mode: 'gemini' | 'deterministic'): ExecutionTrace {
    const totalDurationMs = Date.now() - this.startedAt;
    stats.totalEvaluations += 1;
    stats.totalDurationMs += totalDurationMs;
    if (mode === 'gemini') stats.geminiEvaluations += 1;
    else stats.deterministicEvaluations += 1;

    const trace: ExecutionTrace = {
      traceId: this.traceId,
      model: mode === 'gemini' ? this.model : 'deterministic-rubric',
      totalDurationMs,
      toolsInvoked: [...this.toolsInvoked],
      tokenUsage: this.tokenUsage,
      spans: [...this.spans],
    };

    log('INFO', 'Agent execution trace finished', {
      component: 'telemetry',
      traceId: this.traceId,
      sessionId: this.sessionId,
      mode,
      totalDurationMs,
      toolsInvoked: trace.toolsInvoked,
      tokenUsage: trace.tokenUsage,
    });

    return trace;
  }
}

export function getTelemetryStats(): TelemetryStats {
  return {
    totalEvaluations: stats.totalEvaluations,
    geminiEvaluations: stats.geminiEvaluations,
    deterministicEvaluations: stats.deterministicEvaluations,
    totalToolCalls: stats.totalToolCalls,
    avgDurationMs:
      stats.totalEvaluations > 0 ? Math.round(stats.totalDurationMs / stats.totalEvaluations) : 0,
  };
}
