import { pino } from 'pino';

export type LogSeverity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR';

export interface LogMetadata {
  component?: string;
  phase?: 'INTENT_BEFORE_ACTION' | 'ACTION_OUTCOME' | 'LIFECYCLE' | 'HTTP' | 'GUARDRAIL';
  traceId?: string;
  spanId?: string;
  sessionId?: string;
  durationMs?: number;
  [key: string]: unknown;
}

const SEVERITY_MAP: Record<string, LogSeverity> = {
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
};

/**
 * Dedicated structured JSON logger powered by `pino`, formatted for
 * Google Cloud Logging (`severity`, `message`, `service`, `timestamp`).
 * Never pass unmasked PII or credentials in message or metadata.
 */
export const rootLogger = pino({
  level: process.env.LOG_LEVEL || 'info',
  messageKey: 'message',
  base: { service: 'sfn-educator' },
  timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
  formatters: {
    level(label: string) {
      return { severity: SEVERITY_MAP[label] ?? 'INFO' };
    },
  },
});

export function log(severity: LogSeverity, message: string, metadata: LogMetadata = {}): void {
  switch (severity) {
    case 'DEBUG':
      rootLogger.debug(metadata, message);
      break;
    case 'WARNING':
      rootLogger.warn(metadata, message);
      break;
    case 'ERROR':
      rootLogger.error(metadata, message);
      break;
    default:
      rootLogger.info(metadata, message);
  }
}

/**
 * Explicit Intent Logging helper called BEFORE executing any agent action,
 * tool call, sub-agent delegation, or HITL operation.
 */
export function logActionIntent(
  actionName: string,
  intentSummary: string,
  metadata: LogMetadata = {},
): void {
  rootLogger.info(
    {
      ...metadata,
      phase: 'INTENT_BEFORE_ACTION',
      actionName,
    },
    `Intent: ${intentSummary}`,
  );
}
