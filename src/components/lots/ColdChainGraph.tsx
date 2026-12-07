import React from 'react';
import { ColdChainRecord } from '../../types/lot';
import { ColdChainSummary, ThermalProfile } from '../../types/quality';
import {
  computeChartYDomain,
  getColdChainEvaluation,
  sortColdChainLogsAscending,
} from '../../utils/coldChainStatus';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { Thermometer, AlertCircle, CheckCircle2, Clock, Info } from 'lucide-react';

interface ColdChainGraphProps {
  logs: ColdChainRecord[];
  summary?: ColdChainSummary;
  thermalProfile?: ThermalProfile | null;
}

export const ColdChainGraph: React.FC<ColdChainGraphProps> = ({
  logs,
  summary,
  thermalProfile,
}) => {
  if (!logs || logs.length === 0) {
    return (
      <div className="p-8 text-center bg-white border border-slate-200 rounded-xl text-slate-500 shadow-2xs">
        <Thermometer className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">Sin registros de temperatura en cadena de frío</p>
        <p className="text-xs text-slate-500 mt-1">
          Regístrelos en el módulo QualityTrac para visualizar la curva de temperatura.
        </p>
      </div>
    );
  }

  const profile = thermalProfile || summary?.thermalProfile || null;
  const evaluation = getColdChainEvaluation({
    coldChainSummary: summary,
    coldChainLogs: logs,
    thermalProfile: profile || undefined,
  });

  // Orden cronológico ascendente (más antiguo a la izquierda -> más reciente a la derecha)
  const orderedLogs = sortColdChainLogsAscending(logs);
  const yDomain = computeChartYDomain(orderedLogs, profile);

  const chartData = orderedLogs.map((log, idx) => ({
    name: `#${idx + 1} (${log.time})`,
    temperature: log.temperature,
    effectiveTemperature:
      log.rectifiedAsDataEntryError && log.rectifiedTemperature !== undefined
        ? log.rectifiedTemperature
        : log.temperature,
    rectifiedAsDataEntryError: Boolean(log.rectifiedAsDataEntryError),
    rectifiedTemperature: log.rectifiedTemperature,
    location: log.location,
    status: log.status,
  }));

  const badgeClasses =
    evaluation.tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : evaluation.tone === 'amber'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : evaluation.tone === 'rose'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-slate-50 text-slate-700 border-slate-200';

  const optimalMax = evaluation.optimalMax;
  const criticalMax = evaluation.criticalMax;
  const showDistinctCriticalLine = Math.abs(criticalMax - optimalMax) > 0.01;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-[#0F6CBD]" />
            Curva de Control de Cadena de Frío (°C)
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            {profile?.normativeReference
              ? `${profile.conservationType}: ${profile.normativeReference} | Umbral crítico: > ${criticalMax}°C`
              : `Norma ${evaluation.conservationType}: óptimo ≤ ${optimalMax}°C | umbral crítico: > ${criticalMax}°C`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1 shadow-2xs ${badgeClasses}`}
          >
            {evaluation.tone === 'emerald' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : evaluation.tone === 'amber' ? (
              <Clock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
            )}
            {evaluation.label}
          </span>
        </div>
      </div>

      {evaluation.historicalNote && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-900">
          <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <span>{evaluation.historicalNote}</span>
        </div>
      )}

      {!evaluation.compliant && evaluation.detail && (
        <div
          className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-xs ${
            evaluation.tone === 'amber'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{evaluation.detail}</span>
        </div>
      )}

      <div className="h-64 w-full pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 12, right: 24, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
            <XAxis dataKey="name" stroke="#64748B" fontSize={11} tick={{ fill: '#64748B' }} />
            <YAxis domain={yDomain} stroke="#64748B" fontSize={11} unit="°C" tick={{ fill: '#64748B' }} />
            <RechartsTooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                borderColor: '#E2E8F0',
                borderRadius: '8px',
                color: '#1E293B',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                fontSize: '12px',
              }}
              labelStyle={{ color: '#0F4C81', fontWeight: 'bold' }}
              formatter={(value: any, _name: any, props: any) => {
                const payload = props?.payload;
                if (payload?.rectifiedAsDataEntryError && payload?.rectifiedTemperature !== undefined) {
                  return [
                    `${value}°C (Original inmutable; rectificado a ${payload.rectifiedTemperature}°C)`,
                    'Temperatura',
                  ];
                }
                return [`${value}°C (${payload?.status || 'NORMAL'})`, 'Temperatura'];
              }}
            />
            <ReferenceLine
              y={optimalMax}
              label={{
                value: `Óptimo ≤ ${optimalMax}°C`,
                fill: '#0F9D8A',
                fontSize: 10,
                position: 'insideBottomRight',
              }}
              stroke="#0F9D8A"
              strokeDasharray="4 4"
              strokeWidth={1.8}
            />
            {showDistinctCriticalLine && (
              <ReferenceLine
                y={criticalMax}
                label={{
                  value: `Crítico > ${criticalMax}°C`,
                  fill: '#DC2626',
                  fontSize: 10,
                  position: 'insideTopRight',
                }}
                stroke="#DC2626"
                strokeDasharray="4 4"
                strokeWidth={2}
              />
            )}
            <Line
              type="monotone"
              dataKey="temperature"
              name="Temperatura (°C)"
              stroke="#0F9D8A"
              strokeWidth={3}
              dot={{ r: 5, fill: '#0F9D8A', stroke: '#FFFFFF', strokeWidth: 2 }}
              activeDot={{ r: 8, fill: '#0F6CBD' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
