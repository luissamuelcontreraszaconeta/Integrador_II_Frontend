import { ColdChainRecord, Lot } from '../types/lot';
import { ColdChainComplianceState, ColdChainSummary, ThermalProfile } from '../types/quality';

export interface ColdChainUiEvaluation {
  state: ColdChainComplianceState;
  compliant: boolean;
  dispatchEligible: boolean;
  certificationEligible: boolean;
  hasActiveAlert: boolean;
  label: string;
  shortLabel: string;
  detail: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
  historicalNote?: string;
  optimalMax: number;
  criticalMax: number;
  conservationType: 'CONGELADO' | 'REFRIGERADO';
}

export function sortColdChainLogsAscending(logs: ColdChainRecord[] | undefined | null): ColdChainRecord[] {
  if (!logs || logs.length === 0) return [];
  return [...logs].sort((a, b) => {
    const tA = a.recordedAt ? new Date(a.recordedAt).getTime() : 0;
    const tB = b.recordedAt ? new Date(b.recordedAt).getTime() : 0;
    if (tA !== tB) return tA - tB;
    const idA = Number(a.id) || 0;
    const idB = Number(b.id) || 0;
    return idA - idB;
  });
}

export function computeChartYDomain(
  logs: ColdChainRecord[],
  profile?: ThermalProfile | null
): [number, number] {
  const isRefrig = profile?.conservationType === 'REFRIGERADO';
  const baseMin = profile?.optimalMin ?? (isRefrig ? -2 : -28);
  const baseMax = profile?.criticalMax ?? (isRefrig ? 6 : -10);

  const values: number[] = [baseMin, baseMax];
  if (profile?.optimalMax !== undefined) values.push(profile.optimalMax);
  for (const log of logs) {
    if (typeof log.temperature === 'number' && !Number.isNaN(log.temperature)) {
      values.push(log.temperature);
    }
    if (log.rectifiedAsDataEntryError && typeof log.rectifiedTemperature === 'number') {
      values.push(log.rectifiedTemperature);
    }
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max(3, Math.ceil((rawMax - rawMin) * 0.12));
  return [Math.floor(rawMin - padding), Math.ceil(rawMax + padding)];
}

/**
 * Adaptador único de Frontend para la conformidad térmica.
 * Consume exclusivamente `lot.coldChainSummary` calculado por el backend (fuente única de verdad).
 */
export function getColdChainEvaluation(
  lotOrSummary: Lot | { coldChainSummary?: ColdChainSummary; coldChainLogs?: ColdChainRecord[]; thermalProfile?: ThermalProfile }
): ColdChainUiEvaluation {
  const summary = lotOrSummary.coldChainSummary;
  const profile = summary?.thermalProfile || lotOrSummary.thermalProfile;
  const conservationType = profile?.conservationType || 'CONGELADO';
  const optimalMax = profile?.optimalMax ?? (conservationType === 'REFRIGERADO' ? 4.0 : -18.0);
  const criticalMax = profile?.criticalMax ?? (conservationType === 'REFRIGERADO' ? 4.0 : -15.0);

  if (summary) {
    const state = summary.currentComplianceState;
    const latestStr =
      summary.latestTemperature !== null && summary.latestTemperature !== undefined
        ? `${summary.latestTemperature}°C`
        : 'N/A';

    let label = 'Sin Lecturas';
    let shortLabel = 'Sin Lecturas';
    let tone: ColdChainUiEvaluation['tone'] = 'slate';
    let detail = summary.blockingReason || 'Sin registros de temperatura en cadena de frío.';
    let historicalNote: string | undefined;

    switch (state) {
      case 'CONFORME':
        label = `Conforme (${latestStr})`;
        shortLabel = 'Conforme';
        tone = 'emerald';
        detail = `${summary.totalReadings} lectura(s) registradas. Última temperatura vigente: ${latestStr} (óptimo ≤ ${optimalMax}°C).`;
        break;
      case 'CONFORME_REMEDIATED':
        label = `Conforme — Remediado QA (${latestStr})`;
        shortLabel = 'Conforme (Remediado)';
        tone = 'emerald';
        detail = `Conformidad térmica vigente (${latestStr}). ${summary.qaFavorableCount} desviación(es) histórica(s) evaluada(s) favorablemente por QA.`;
        historicalNote = `Historial inmutable: ${summary.historicalCriticalCount} lectura(s) crítica(s) subsanada(s) con evaluación QA favorable.`;
        break;
      case 'CONFORME_RECTIFIED':
        label = `Conforme — Rectificado QA (${latestStr})`;
        shortLabel = 'Conforme (Rectificado)';
        tone = 'emerald';
        detail = `Conformidad térmica vigente (${latestStr}). Error de digitación rectificado auditadamente y aprobado por QA.`;
        historicalNote = `Historial inmutable: ${summary.rectifiedDataEntryErrorCount} lectura(s) rectificada(s) por error de digitación con aval QA.`;
        break;
      case 'PENDING_QA_EVALUATION':
        label = 'Subsanación Pendiente QA';
        shortLabel = 'Pendiente QA';
        tone = 'amber';
        detail =
          summary.blockingReason ||
          `Subsanación registrada (${summary.remediatedPendingQaCount} incidencia(s)), pendiente de evaluación explícita por QA autorizado.`;
        break;
      case 'QA_UNFAVORABLE':
        label = 'QA Desfavorable';
        shortLabel = 'QA Desfavorable';
        tone = 'rose';
        detail =
          summary.blockingReason ||
          'Evaluación QA desfavorable sobre desviación de cadena de frío. Avance bloqueado.';
        break;
      case 'ACTIVE_DEVIATION':
        label = 'Desviación Térmica Activa';
        shortLabel = 'Alerta Activa';
        tone = 'rose';
        detail =
          summary.blockingReason ||
          'Desviación crítica de temperatura pendiente de subsanación y evaluación QA.';
        break;
      case 'STALE_DATA':
        label = 'Lecturas Obsoletas (>12h)';
        shortLabel = 'Lectura Obsoleta';
        tone = 'amber';
        detail = summary.blockingReason || 'La última lectura térmica excede el límite de frescura de 12 horas.';
        break;
      case 'WARNING_ACTIVE':
        label = `Advertencia Térmica (${latestStr})`;
        shortLabel = 'Advertencia';
        tone = 'amber';
        detail =
          summary.blockingReason ||
          `Última lectura (${latestStr}) en banda de advertencia (óptimo ≤ ${optimalMax}°C, crítico > ${criticalMax}°C).`;
        break;
      case 'NO_DATA':
      default:
        label = 'Sin Lecturas';
        shortLabel = 'Sin Lecturas';
        tone = 'slate';
        detail = summary.blockingReason || 'Sin registros de temperatura en cadena de frío.';
        break;
    }

    const hasActiveAlert =
      state === 'ACTIVE_DEVIATION' ||
      state === 'QA_UNFAVORABLE' ||
      state === 'PENDING_QA_EVALUATION' ||
      state === 'STALE_DATA' ||
      state === 'WARNING_ACTIVE';

    return {
      state,
      compliant: summary.compliant,
      dispatchEligible: summary.dispatchEligible,
      certificationEligible: summary.certificationEligible,
      hasActiveAlert,
      label,
      shortLabel,
      detail,
      tone,
      historicalNote,
      optimalMax,
      criticalMax,
      conservationType,
    };
  }

  // Fallback conservador si algún fixture antiguo en tests no incluye coldChainSummary
  const logs = lotOrSummary.coldChainLogs || [];
  if (logs.length === 0) {
    return {
      state: 'NO_DATA',
      compliant: false,
      dispatchEligible: false,
      certificationEligible: false,
      hasActiveAlert: false,
      label: 'Sin Lecturas',
      shortLabel: 'Sin Lecturas',
      detail: 'Sin registros de temperatura en cadena de frío.',
      tone: 'slate',
      optimalMax,
      criticalMax,
      conservationType,
    };
  }

  const hasCrit = logs.some((l) => l.status === 'CRITICAL' && !l.rectifiedAsDataEntryError);
  if (hasCrit) {
    return {
      state: 'ACTIVE_DEVIATION',
      compliant: false,
      dispatchEligible: false,
      certificationEligible: false,
      hasActiveAlert: true,
      label: 'Desviación Térmica Activa',
      shortLabel: 'Alerta Activa',
      detail: 'Desviación crítica de temperatura pendiente de subsanación y evaluación QA.',
      tone: 'rose',
      optimalMax,
      criticalMax,
      conservationType,
    };
  }

  const sorted = sortColdChainLogsAscending(logs);
  const latest = sorted[sorted.length - 1];
  if (latest.status === 'WARNING') {
    return {
      state: 'WARNING_ACTIVE',
      compliant: false,
      dispatchEligible: false,
      certificationEligible: false,
      hasActiveAlert: true,
      label: `Advertencia Térmica (${latest.temperature}°C)`,
      shortLabel: 'Advertencia',
      detail: `Última lectura (${latest.temperature}°C) fuera de rango óptimo (≤ ${optimalMax}°C).`,
      tone: 'amber',
      optimalMax,
      criticalMax,
      conservationType,
    };
  }

  return {
    state: 'CONFORME',
    compliant: true,
    dispatchEligible: true,
    certificationEligible: true,
    hasActiveAlert: false,
    label: `Conforme (${latest.temperature}°C)`,
    shortLabel: 'Conforme',
    detail: `${logs.length} lectura(s) registradas. Última lectura vigente: ${latest.temperature}°C.`,
    tone: 'emerald',
    optimalMax,
    criticalMax,
    conservationType,
  };
}
