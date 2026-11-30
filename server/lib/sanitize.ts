/**
 * Context Hygiene & Prompt Sanitization utilities.
 * Redacts PII (emails, Brazilian CPF/CNPJ, bearer/API tokens) before
 * sending user text to LLMs or emitting structured logs.
 */

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const CPF_REGEX = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const CNPJ_REGEX = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const SECRET_REGEX = /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,})\b/g;

export interface SanitizeResult {
  sanitized: string;
  redactions: number;
}

/**
 * Masks common PII and secret patterns from user-supplied text.
 */
export function sanitizeUserText(input: string): SanitizeResult {
  let redactions = 0;

  const replaceWithCount = (text: string, regex: RegExp, token: string): string =>
    text.replace(regex, () => {
      redactions += 1;
      return token;
    });

  let sanitized = input;
  sanitized = replaceWithCount(sanitized, EMAIL_REGEX, '[REDACTED_EMAIL]');
  sanitized = replaceWithCount(sanitized, CPF_REGEX, '[REDACTED_TAX_ID]');
  sanitized = replaceWithCount(sanitized, CNPJ_REGEX, '[REDACTED_TAX_ID]');
  sanitized = replaceWithCount(sanitized, SECRET_REGEX, '[REDACTED_SECRET]');

  return { sanitized, redactions };
}

/**
 * Resolves [[VARIABLE_NAME]] placeholders from runtime overrides or process.env
 * without ever hardcoding sensitive values in prompts.
 */
export function resolveContext(
  template: string,
  overrides: Record<string, string | undefined> = {},
): string {
  return template.replace(/\[\[([^\]]+)\]\]/g, (match, rawKey: string) => {
    const key = rawKey.trim();
    if (overrides[key] !== undefined) return overrides[key] as string;
    if (process.env[key] !== undefined) return process.env[key] as string;
    return match;
  });
}
