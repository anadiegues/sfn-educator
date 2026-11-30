import { SpanStatusCode, trace, type Tracer } from '@opentelemetry/api';
import { BasicTracerProvider } from '@opentelemetry/sdk-trace-base';
import type {
  ExecutionTrace,
  RoutingDecision,
  TokenUsage,
  TraceSpan,
} from '../../shared/types.js';
import { log, logActionIntent } from '../lib/logger.js';

// Register a real OpenTelemetry TracerProvider once per process
const tracerProvider = new BasicTracerProvider();
trace.setGlobalTracerProvider(tracerProvider);

const otelTracer: Tracer = trace.getTracer('sfn-educator-agent', '1.2.0');

export interface TelemetryStats {
  totalEvaluations: number;
  geminiEvaluations: number;
  deterministicEvaluations: number;
  totalToolCalls: number;
  totalAgentCalls: number;
  avgDurationMs: number;
}

const stats = {
  totalEvaluations: 0,
  geminiEvaluations: 0,
  deterministicEvaluations: 0,
  totalToolCalls: 0,
  totalAgentCalls: 0,
  totalDurationMs: 0,
};

/**
 * OpenTelemetry-backed tracer for multi-agent execution.
 * - Uses real `@opentelemetry/api` spans, traceIds, and spanIds.
 * - Emits explicit `INTENT_BEFORE_ACTION` logs before every tool/agent/guardrail step.
 * - Records `ACTION_OUTCOME` spans, latency, and token usage via `pino`.
 */
export class AgentTracer {
  readonly traceId: string;
  private readonly rootSpan = otelTracer.startSpan('sfn.defense.orchestrate');
  private readonly startedAt: number;
  private readonly spans: TraceSpan[] = [];
  private readonly toolsInvoked: string[] = [];
  private readonly agentsInvoked: string[] = [];
  private tokenUsage?: TokenUsage;
  private routing: RoutingDecision;

  constructor(private readonly sessionId: string, routing: RoutingDecision) {
    this.startedAt = Date.now();
    this.routing = routing;
    this.traceId = this.rootSpan.spanContext().traceId;
    this.rootSpan.setAttributes({
      'sfn.session_id': sessionId,
      'sfn.routing.tier': routing.tier,
      'sfn.routing.model': routing.selectedModel,
    });
  }

  /**
   * Logs intent BEFORE executing an action, runs the action inside an
   * OpenTelemetry span, and logs the structured outcome.
   */
  async span<T>(
    name: string,
    kind: TraceSpan['kind'],
    intentDescription: string,
    fn: () => Promise<T> | T,
    attributes?: Record<string, string | number | boolean>,
  ): Promise<T> {
    const childSpan = otelTracer.startSpan(name, {
      attributes: {
        'sfn.session_id': this.sessionId,
        'sfn.span_kind': kind,
        ...attributes,
      },
    });
    const spanId = childSpan.spanContext().spanId;

    // Explicit Intent Logging BEFORE executing the action
    logActionIntent(name, intentDescription, {
      component: 'telemetry',
      traceId: this.traceId,
      spanId,
      sessionId: this.sessionId,
      spanKind: kind,
      ...attributes,
    });

    const start = Date.now();
    try {
      const result = await fn();
      const durationMs = Date.now() - start;
      childSpan.setStatus({ code: SpanStatusCode.OK });
      childSpan.end();

      this.spans.push({ spanId, name, kind, durationMs, status: 'ok', attributes });
      if (kind === 'tool') {
        this.toolsInvoked.push(name);
        stats.totalToolCalls += 1;
      } else if (kind === 'agent') {
        this.agentsInvoked.push(name);
        stats.totalAgentCalls += 1;
      }

      log('INFO', `Action outcome: ${name} succeeded`, {
        component: 'telemetry',
        phase: 'ACTION_OUTCOME',
        traceId: this.traceId,
        spanId,
        sessionId: this.sessionId,
        spanName: name,
        spanKind: kind,
        durationMs,
        ...attributes,
      });
      return result;
    } catch (err) {
      const durationMs = Date.now() - start;
      const errMsg = err instanceof Error ? err.message : String(err);
      childSpan.setStatus({ code: SpanStatusCode.ERROR, message: errMsg });
      childSpan.end();

      this.spans.push({ spanId, name, kind, durationMs, status: 'error', attributes });
      log('ERROR', `Action outcome: ${name} failed`, {
        component: 'telemetry',
        phase: 'ACTION_OUTCOME',
        traceId: this.traceId,
        spanId,
        sessionId: this.sessionId,
        spanName: name,
        spanKind: kind,
        durationMs,
        error: errMsg,
      });
      throw err;
    }
  }

  recordFallback(name: string, reason: string): void {
    const childSpan = otelTracer.startSpan(name, { attributes: { reason } });
    const spanId = childSpan.spanContext().spanId;
    childSpan.end();
    this.spans.push({
      spanId,
      name,
      kind: 'llm',
      durationMs: 0,
      status: 'fallback',
      attributes: { reason },
    });
  }

  addTokenUsage(usage?: Partial<TokenUsage>): void {
    if (!usage) return;
    const prev = this.tokenUsage ?? { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 };
    this.tokenUsage = {
      promptTokens: prev.promptTokens + (usage.promptTokens ?? 0),
      candidatesTokens: prev.candidatesTokens + (usage.candidatesTokens ?? 0),
      totalTokens: prev.totalTokens + (usage.totalTokens ?? 0),
    };
  }

  finish(mode: 'gemini' | 'deterministic'): ExecutionTrace {
    const totalDurationMs = Date.now() - this.startedAt;
    stats.totalEvaluations += 1;
    stats.totalDurationMs += totalDurationMs;
    if (mode === 'gemini') stats.geminiEvaluations += 1;
    else stats.deterministicEvaluations += 1;

    this.rootSpan.setAttributes({
      'sfn.mode': mode,
      'sfn.duration_ms': totalDurationMs,
      'sfn.tools_count': this.toolsInvoked.length,
      'sfn.agents_count': this.agentsInvoked.length,
    });
    this.rootSpan.setStatus({ code: SpanStatusCode.OK });
    this.rootSpan.end();

    const executionTrace: ExecutionTrace = {
      traceId: this.traceId,
      model: mode === 'gemini' ? this.routing.selectedModel : 'deterministic-multi-agent',
      totalDurationMs,
      toolsInvoked: [...this.toolsInvoked],
      agentsInvoked: [...this.agentsInvoked],
      routing: this.routing,
      tokenUsage: this.tokenUsage,
      spans: [...this.spans],
    };

    log('INFO', 'OpenTelemetry agent trace finished', {
      component: 'telemetry',
      phase: 'LIFECYCLE',
      traceId: this.traceId,
      sessionId: this.sessionId,
      mode,
      totalDurationMs,
      toolsInvoked: executionTrace.toolsInvoked,
      agentsInvoked: executionTrace.agentsInvoked,
      tokenUsage: executionTrace.tokenUsage,
    });

    return executionTrace;
  }
}

export function getTelemetryStats(): TelemetryStats {
  return {
    totalEvaluations: stats.totalEvaluations,
    geminiEvaluations: stats.geminiEvaluations,
    deterministicEvaluations: stats.deterministicEvaluations,
    totalToolCalls: stats.totalToolCalls,
    totalAgentCalls: stats.totalAgentCalls,
    avgDurationMs:
      stats.totalEvaluations > 0 ? Math.round(stats.totalDurationMs / stats.totalEvaluations) : 0,
  };
}
