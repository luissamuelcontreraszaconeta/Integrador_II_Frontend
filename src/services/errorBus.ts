/**
 * Bus ligero de sanitización y captura de errores críticos en frontend (BR-UAT-07).
 * Nunca expone stack traces, tokens JWT ni consultas SQL al usuario final.
 */

export interface CriticalErrorContext {
  title?: string;
  message: string;
  httpStatus?: number;
  errorCode?: string;
  correlationId?: string;
  module?: string;
  route?: string;
  actionAttempted?: string;
  isNetworkError?: boolean;
  isRenderCrash?: boolean;
  timestamp: string;
}

type ErrorListener = (err: CriticalErrorContext) => void;
const listeners = new Set<ErrorListener>();

export function sanitizeErrorMessage(raw?: string | null): string {
  if (!raw || !raw.trim()) {
    return 'Ocurrió un inconveniente inesperado al procesar la operación.';
  }
  const firstLine = raw.split('\n')[0] || raw;
  const cleaned = firstLine
    .replace(/at\s+[a-zA-Z0-9_.$<>]+\([^)]*\)/g, '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|secret|token|apikey)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/\b(SELECT|INSERT|UPDATE|DELETE)\s+.+\bFROM\b.+/gi, 'Error interno de persistencia de datos.')
    .trim();
  return cleaned || 'Ocurrió un inconveniente inesperado al procesar la operación.';
}

export function generateClientCorrelationId(prefix = 'ui'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function emitCriticalError(err: CriticalErrorContext): void {
  listeners.forEach((fn) => {
    try {
      fn(err);
    } catch {
      // Never cascade listener failures
    }
  });
}

export function subscribeCriticalErrors(listener: ErrorListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let globalListenersInstalled = false;

export function installGlobalErrorListeners(): void {
  if (globalListenersInstalled || typeof window === 'undefined') return;
  globalListenersInstalled = true;

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const rawMsg =
      typeof reason === 'string'
        ? reason
        : reason instanceof Error
        ? reason.message
        : 'Promesa rechazada no controlada.';
    // Log sanitizado para diagnóstico sin interrumpir flujos ya manejados por componentes
    console.error('[ExporTrace Global Error Guard] Unhandled rejection:', sanitizeErrorMessage(rawMsg));
  });
}
