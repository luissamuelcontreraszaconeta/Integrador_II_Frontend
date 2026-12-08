import { describe, it, expect } from 'vitest';
import {
  computeChartYDomain,
  getColdChainEvaluation,
  sortColdChainLogsAscending,
} from '../src/utils/coldChainStatus';
import { ColdChainRecord } from '../src/types/lot';
import { ColdChainSummary, ThermalProfile } from '../src/types/quality';

const frozenProfile: ThermalProfile = {
  conservationType: 'CONGELADO',
  optimalMin: -25,
  optimalMax: -18,
  warningMax: -15,
  criticalMax: -15,
  normativeReference: 'Norma SANIPES / Codex Alimentarius (≤ -18.0°C)',
};

const refrigProfile: ThermalProfile = {
  conservationType: 'REFRIGERADO',
  optimalMin: 0,
  optimalMax: 2,
  warningMax: 4,
  criticalMax: 4,
  normativeReference: 'Norma Sanitaria Frescos/Refrigerados (≤ 4.0°C)',
};

function makeSummary(overrides: Partial<ColdChainSummary>): ColdChainSummary {
  return {
    lotId: '4',
    lotCode: 'EXP-2026-004',
    currentComplianceState: 'CONFORME',
    compliant: true,
    certificationEligible: true,
    dispatchEligible: true,
    fresh: true,
    blockingReason: null,
    totalReadings: 5,
    latestTemperature: -22.6,
    latestStatus: 'NORMAL',
    latestRecordedAt: '2026-12-07T03:22:12',
    latestRectified: false,
    hasHistoricalCriticalReading: false,
    historicalCriticalCount: 0,
    hasActiveDeviation: false,
    activeIncidentCount: 0,
    unlinkedCriticalCount: 0,
    hasRectifiedDataEntryError: false,
    rectifiedDataEntryErrorCount: 0,
    hasRecordedRemediationPendingQa: false,
    remediatedPendingQaCount: 0,
    qaFavorableCount: 0,
    hasQaUnfavorable: false,
    qaUnfavorableCount: 0,
    thermalProfile: frozenProfile,
    ...overrides,
  };
}

describe('coldChainStatus (OBS-RC4-02 — Opción 2 Estricta)', () => {
  it('ordena las lecturas cronológicamente ASC para el gráfico (más antigua izquierda -> más reciente derecha)', () => {
    const descLogs: ColdChainRecord[] = [
      { id: '5', recordedAt: '2026-12-07T03:22:12', time: '03:22:12', temperature: -22.6, location: 'C1', responsible: 'QA', status: 'NORMAL' },
      { id: '4', recordedAt: '2026-12-07T03:20:00', time: '03:20:00', temperature: -20.5, location: 'C1', responsible: 'QA', status: 'NORMAL' },
      { id: '2', recordedAt: '2026-12-07T03:15:54', time: '03:15:54', temperature: 12.0, location: 'C1', responsible: 'QA', status: 'CRITICAL' },
      { id: '1', recordedAt: '2026-12-07T03:15:10', time: '03:15:10', temperature: 0.0, location: 'C1', responsible: 'QA', status: 'CRITICAL' },
    ];

    const asc = sortColdChainLogsAscending(descLogs);
    expect(asc.map((l) => l.temperature)).toEqual([0.0, 12.0, -20.5, -22.6]);
  });

  it('calcula dominio Y dinámico abarcando picos positivos (+12°C) y perfiles REFRIGERADO', () => {
    const logsWithSpike: ColdChainRecord[] = [
      { id: '1', recordedAt: '2026-12-07T03:15:10', time: '03:15:10', temperature: 12.0, location: 'C1', responsible: 'QA', status: 'CRITICAL' },
      { id: '2', recordedAt: '2026-12-07T03:22:12', time: '03:22:12', temperature: -22.6, location: 'C1', responsible: 'QA', status: 'NORMAL' },
    ];
    const [minFrozen, maxFrozen] = computeChartYDomain(logsWithSpike, frozenProfile);
    expect(minFrozen).toBeLessThanOrEqual(-25);
    expect(maxFrozen).toBeGreaterThanOrEqual(12);

    const [minRefrig, maxRefrig] = computeChartYDomain(
      [{ id: '3', recordedAt: '2026-12-07T04:00:00', time: '04:00', temperature: 1.5, location: 'C2', responsible: 'QA', status: 'NORMAL' }],
      refrigProfile
    );
    expect(minRefrig).toBeLessThanOrEqual(0);
    expect(maxRefrig).toBeGreaterThanOrEqual(4);
  });

  it('mantiene bloqueo en PENDING_QA_EVALUATION cuando las incidencias están RESOLVED sin evaluación QA', () => {
    const summary = makeSummary({
      currentComplianceState: 'PENDING_QA_EVALUATION',
      compliant: false,
      certificationEligible: false,
      dispatchEligible: false,
      hasHistoricalCriticalReading: true,
      historicalCriticalCount: 2,
      hasRecordedRemediationPendingQa: true,
      remediatedPendingQaCount: 2,
      blockingReason: 'Subsanación térmica registrada (RESOLVED), pero pendiente de evaluación explícita por QA autorizado.',
    });

    const evalRes = getColdChainEvaluation({ coldChainSummary: summary });
    expect(evalRes.compliant).toBe(false);
    expect(evalRes.dispatchEligible).toBe(false);
    expect(evalRes.hasActiveAlert).toBe(true);
    expect(evalRes.tone).toBe('amber');
    expect(evalRes.shortLabel).toBe('Pendiente QA');
  });

  it('habilita despacho y elimina alerta roja en CONFORME_REMEDIATED conservando nota histórica inmutable', () => {
    const summary = makeSummary({
      currentComplianceState: 'CONFORME_REMEDIATED',
      compliant: true,
      certificationEligible: true,
      dispatchEligible: true,
      hasHistoricalCriticalReading: true,
      historicalCriticalCount: 2,
      qaFavorableCount: 2,
    });

    const evalRes = getColdChainEvaluation({ coldChainSummary: summary });
    expect(evalRes.compliant).toBe(true);
    expect(evalRes.dispatchEligible).toBe(true);
    expect(evalRes.hasActiveAlert).toBe(false);
    expect(evalRes.tone).toBe('emerald');
    expect(evalRes.historicalNote).toContain('2 lectura(s) crítica(s)');
  });

  it('distingue correctamente CONFORME_RECTIFIED (error de digitación aprobado por QA) y QA_UNFAVORABLE', () => {
    const rectEval = getColdChainEvaluation({
      coldChainSummary: makeSummary({
        currentComplianceState: 'CONFORME_RECTIFIED',
        hasHistoricalCriticalReading: true,
        historicalCriticalCount: 1,
        hasRectifiedDataEntryError: true,
        rectifiedDataEntryErrorCount: 1,
        qaFavorableCount: 1,
      }),
    });
    expect(rectEval.compliant).toBe(true);
    expect(rectEval.shortLabel).toBe('Conforme (Rectificado)');
    expect(rectEval.historicalNote).toContain('error de digitación');

    const unfavEval = getColdChainEvaluation({
      coldChainSummary: makeSummary({
        currentComplianceState: 'QA_UNFAVORABLE',
        compliant: false,
        certificationEligible: false,
        dispatchEligible: false,
        hasQaUnfavorable: true,
        qaUnfavorableCount: 1,
      }),
    });
    expect(unfavEval.compliant).toBe(false);
    expect(unfavEval.dispatchEligible).toBe(false);
    expect(unfavEval.tone).toBe('rose');
    expect(unfavEval.hasActiveAlert).toBe(true);
  });
});
