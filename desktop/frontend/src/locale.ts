import { englishMessages } from './messages.en.ts';
import { chineseDiagnostics } from './diagnostics.zh.ts';

type Values = Record<string, string | number | bigint | null | undefined>;

function isEnglish(): boolean {
  return typeof document !== 'undefined' && document.documentElement.lang === 'en-US';
}

// The host sets the document language before React renders. Source metadata
// never goes through this catalog.
export function t(message: string, values?: Values): string {
  const pattern = isEnglish() && Object.hasOwn(englishMessages, message) ? englishMessages[message] : message;
  return values ? pattern.replace(/\{(\w+)\}/g, (placeholder, key) =>
    Object.hasOwn(values, key) ? String(values[key] ?? '') : placeholder) : pattern;
}

export function diagnosticMessage(code: string, message: string): string {
  return !isEnglish() && Object.hasOwn(chineseDiagnostics, code) ? chineseDiagnostics[code] : message;
}

export function diagnosticSeverity(severity: string): string {
  return severity === 'error' ? t('错误') : severity === 'warning' ? t('警告') : severity;
}
