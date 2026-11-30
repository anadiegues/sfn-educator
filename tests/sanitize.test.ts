import { describe, expect, it } from 'vitest';
import { resolveContext, sanitizeUserText } from '../server/lib/sanitize.js';

describe('Context Hygiene & Sanitization', () => {
  it('redacts emails, CPF, CNPJ, and API keys', () => {
    const raw =
      'Contact director@bank.com.br with CPF 123.456.789-00, CNPJ 12.345.678/0001-99, key AIzaSyD-1234567890abcdefghij123456';
    const { sanitized, redactions } = sanitizeUserText(raw);

    expect(redactions).toBe(4);
    expect(sanitized).toContain('[REDACTED_EMAIL]');
    expect(sanitized).toContain('[REDACTED_TAX_ID]');
    expect(sanitized).toContain('[REDACTED_SECRET]');
    expect(sanitized).not.toContain('director@bank.com.br');
    expect(sanitized).not.toContain('123.456.789-00');
  });

  it('leaves clean technical text untouched', () => {
    const clean = 'Deploy Cloud Spanner in southamerica-east1 for BACEN Res. 4.893 compliance.';
    const { sanitized, redactions } = sanitizeUserText(clean);
    expect(redactions).toBe(0);
    expect(sanitized).toBe(clean);
  });

  it('resolves [[VARIABLE]] placeholders with overrides and leaves unknown ones intact', () => {
    const result = resolveContext('Project [[GCP_PROJECT]] in [[UNKNOWN_VAR]]', {
      GCP_PROJECT: 'ge-demos',
    });
    expect(result).toBe('Project ge-demos in [[UNKNOWN_VAR]]');
  });
});
