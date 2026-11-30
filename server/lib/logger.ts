export type LogSeverity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR';

export interface LogMetadata {
  component?: string;
  requestId?: string;
  durationMs?: number;
  [key: string]: unknown;
}

/**
 * Emits Google Cloud Logging-compatible structured JSON logs.
 * Never pass unmasked PII or credentials in message or metadata.
 */
export function log(severity: LogSeverity, message: string, metadata: LogMetadata = {}): void {
  const entry = {
    severity,
    message,
    service: 'sfn-educator',
    timestamp: new Date().toISOString(),
    ...metadata,
  };
  const line = JSON.stringify(entry);
  if (severity === 'ERROR') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}
