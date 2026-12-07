import React, { useState, useEffect } from 'react';
import { useLots } from '../../context/LotContext';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/layout/PageHeader';
import { Select } from '../../components/ui/Select';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ColdChainGraph } from '../../components/lots/ColdChainGraph';
import { coldChainApiService } from '../../services/qualityService';
import { IncidentErrorPanel } from '../../components/support/IncidentErrorPanel';
import { ApiError } from '../../services/apiClient';
import {
  ColdChainIncident,
  ColdChainIncidentCategory,
  ColdChainQaDisposition,
  ColdChainSummary,
  ThermalProfile,
} from '../../types/quality';
import { parseTemperatureInput, sanitizeDecimalInput } from '../../utils/numericInput';
import {
  Thermometer,
  Plus,
  Send,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';

interface ColdChainPageProps {
  onNavigate: (path: string) => void;
}

export const ColdChainPage: React.FC<ColdChainPageProps> = ({ onNavigate }) => {
  const { lots, addColdChainLog, refreshData } = useLots();
  const { currentRole } = useAuth();
  const userRole = (currentRole || '').toUpperCase();
  const canEvaluateQa = userRole === 'QA' || userRole === 'SUPERADMIN';

  const [selectedLotId, setSelectedLotId] = useState<string>(lots[0]?.id || '');
  const [tempInput, setTempInput] = useState<string>('');
  const [tempValidationError, setTempValidationError] = useState<string | null>(null);
  const [location, setLocation] = useState('Cámara N° 01 - Almacén Paita');
  const [responsible, setResponsible] = useState('Inspector QA de Turno');
  const [obs, setObs] = useState('Auditoría térmica de rutina');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Thermal Profile, Summary & Incidents
  const [thermalProfile, setThermalProfile] = useState<ThermalProfile | null>(null);
  const [coldSummary, setColdSummary] = useState<ColdChainSummary | null>(null);
  const [incidents, setIncidents] = useState<ColdChainIncident[]>([]);

  // Modal 1: Subsanación / Rectificación técnica (RESOLVED -> PENDING QA)
  const [selectedIncident, setSelectedIncident] = useState<ColdChainIncident | null>(null);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [incidentCategory, setIncidentCategory] = useState<ColdChainIncidentCategory>('THERMAL_DEVIATION');
  const [rectifiedTempInput, setRectifiedTempInput] = useState('');
  const [techJustification, setTechJustification] = useState('');
  const [actionsTaken, setActionsTaken] = useState(
    'Re-estabilización en túnel de congelación y verificación con termómetro patrón.'
  );
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  // Modal 2: Evaluación QA Explícita (FAVORABLE | DESFAVORABLE)
  const [qaIncident, setQaIncident] = useState<ColdChainIncident | null>(null);
  const [isQaModalOpen, setIsQaModalOpen] = useState(false);
  const [qaDisposition, setQaDisposition] = useState<'FAVORABLE' | 'DESFAVORABLE'>('FAVORABLE');
  const [qaNotes, setQaNotes] = useState('');
  const [rejectLotOnUnfavorable, setRejectLotOnUnfavorable] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [isEvaluatingQa, setIsEvaluatingQa] = useState(false);

  const [coldError, setColdError] = useState<{
    message: string;
    status?: number;
    code?: string;
    reqId?: string;
    action?: string;
  } | null>(null);

  const selectedLot = lots.find((l) => l.id === selectedLotId) || lots[0];

  useEffect(() => {
    if ((!selectedLotId || !lots.some((l) => l.id === selectedLotId)) && lots.length > 0) {
      setSelectedLotId(lots[0].id);
    }
  }, [lots, selectedLotId]);

  useEffect(() => {
    if (selectedLot?.id) {
      loadThermalData(selectedLot.id);
    }
  }, [selectedLot?.id]);

  const loadThermalData = async (lotId: string) => {
    try {
      const [profile, incs, summary] = await Promise.all([
        coldChainApiService.getThermalProfile(lotId),
        coldChainApiService.getIncidentsByLotId(lotId),
        coldChainApiService.getSummaryByLotId(lotId),
      ]);
      setThermalProfile(profile);
      setIncidents(incs || []);
      setColdSummary(summary || null);
    } catch {
      // Fallback to LotDTO fields if available
    }
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLotId) return;
    setTempValidationError(null);
    const parsedTemp = parseTemperatureInput(tempInput);
    if (!parsedTemp.valid || parsedTemp.value === undefined) {
      setTempValidationError(parsedTemp.error || 'Ingrese una temperatura válida.');
      return;
    }

    setIsSubmitting(true);
    setColdError(null);
    try {
      await addColdChainLog(selectedLotId, parsedTemp.value, location, obs);
      setTempInput('');
      setObs('Auditoría térmica de rutina');
      await loadThermalData(selectedLotId);
      if (refreshData) await refreshData();
    } catch (err: any) {
      const apiErr = err as ApiError;
      setColdError({
        message: apiErr?.message || 'Error al registrar lectura de temperatura en cámara.',
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
        action: `Registrar temperatura (${parsedTemp.value}°C) en cámara ${location}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenResolveModal = (incident: ColdChainIncident) => {
    setSelectedIncident(incident);
    setIncidentCategory('THERMAL_DEVIATION');
    setRectifiedTempInput('');
    setTechJustification('');
    setActionsTaken('Re-estabilización en túnel de congelación y verificación con termómetro patrón.');
    setResolveError(null);
    setIsResolveModalOpen(true);
  };

  const handleResolveIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    if (techJustification.trim().length < 15) {
      setResolveError('La justificación técnica debe contener al menos 15 caracteres descriptivos.');
      return;
    }

    let rectifiedTemp: number | undefined;
    if (incidentCategory === 'DATA_ENTRY_ERROR') {
      const parsed = parseTemperatureInput(rectifiedTempInput);
      if (!parsed.valid || parsed.value === undefined) {
        setResolveError('Debe ingresar la temperatura real verificada para rectificar el error de digitación.');
        return;
      }
      rectifiedTemp = parsed.value;
    }

    setIsResolving(true);
    setResolveError(null);
    try {
      await coldChainApiService.resolveIncident(selectedIncident.id, {
        technicalJustification: techJustification.trim(),
        actionsTaken: actionsTaken.trim(),
        observations:
          incidentCategory === 'DATA_ENTRY_ERROR'
            ? 'Rectificación auditable de error de digitación (pendiente evaluación QA).'
            : 'Subsanación técnica registrada (pendiente evaluación QA).',
        incidentCategory,
        ...(rectifiedTemp !== undefined ? { rectifiedTemperature: rectifiedTemp } : {}),
      });
      setIsResolveModalOpen(false);
      await loadThermalData(selectedLot.id);
      if (refreshData) await refreshData();
    } catch (err: any) {
      setResolveError(err.message || 'Error al registrar la subsanación.');
    } finally {
      setIsResolving(false);
    }
  };

  const handleOpenQaModal = (incident: ColdChainIncident) => {
    setQaIncident(incident);
    setQaDisposition('FAVORABLE');
    setQaNotes('');
    setRejectLotOnUnfavorable(false);
    setQaError(null);
    setIsQaModalOpen(true);
  };

  const handleQaEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaIncident) return;
    if (qaNotes.trim().length < 15) {
      setQaError('El sustento de evaluación QA debe contener al menos 15 caracteres descriptivos.');
      return;
    }

    setIsEvaluatingQa(true);
    setQaError(null);
    try {
      await coldChainApiService.evaluateIncidentByQa(qaIncident.id, {
        disposition: qaDisposition,
        evaluationNotes: qaNotes.trim(),
        rejectLot: qaDisposition === 'DESFAVORABLE' ? rejectLotOnUnfavorable : false,
      });
      setIsQaModalOpen(false);
      await loadThermalData(selectedLot.id);
      if (refreshData) await refreshData();
    } catch (err: any) {
      setQaError(err.message || 'Error al emitir evaluación QA.');
    } finally {
      setIsEvaluatingQa(false);
    }
  };

  const activeIncidents = incidents.filter((i) => i.status === 'ACTIVE' || i.status === 'UNDER_REVIEW');
  const pendingQaIncidents = incidents.filter(
    (i) => i.status === 'RESOLVED' && (!i.qaDisposition || i.qaDisposition === 'PENDING')
  );
  const effectiveSummary = coldSummary || selectedLot?.coldChainSummary;

  const renderQaBadge = (disp?: ColdChainQaDisposition) => {
    if (disp === 'FAVORABLE') {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
          QA FAVORABLE
        </span>
      );
    }
    if (disp === 'DESFAVORABLE') {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-rose-100 text-rose-800 border border-rose-200">
          QA DESFAVORABLE
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-amber-100 text-amber-800 border border-amber-200">
        PENDIENTE EVALUACIÓN QA
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Control Centralizado de Cadena de Frío"
        subtitle="Vigilancia normativa de temperatura por perfil de especie, subsanaciones y evaluación QA estricta"
        breadcrumbs={[
          { label: 'Inicio', onClick: () => onNavigate('/dashboard') },
          { label: 'QualityTrac', onClick: () => onNavigate('/quality') },
          { label: 'Cadena de Frío' },
        ]}
      />

      {coldError && (
        <IncidentErrorPanel
          title="Error en registro de Cadena de Frío"
          message={coldError.message}
          httpStatus={coldError.status}
          errorCode={coldError.code}
          technicalRequestId={coldError.reqId}
          module="FRIO"
          route="/quality/coldchain"
          category="COLD_CHAIN"
          lotId={Number(selectedLot?.id) || undefined}
          lotCode={selectedLot?.code}
          actionAttempted={coldError.action || 'Registrar lectura térmica en cadena de frío'}
          onDismiss={() => setColdError(null)}
          onNavigate={onNavigate}
        />
      )}

      {/* Lot selector bar + Thermal Profile Badge */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full md:w-96">
          <Thermometer className="w-5 h-5 text-[#0F6CBD] shrink-0" />
          <Select
            label="Seleccionar Lote para Auditoría Térmica"
            value={selectedLotId}
            onChange={(e) => setSelectedLotId(e.target.value)}
            options={lots.map((l) => ({
              value: l.id,
              label: `${l.code} - ${l.production.productName}`,
            }))}
          />
        </div>

        {thermalProfile && (
          <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-lg text-xs">
            <div className="p-1.5 bg-[#0F6CBD]/10 rounded-md text-[#0F6CBD]">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-slate-800">
                Perfil: <span className="text-[#0F6CBD] font-mono">{thermalProfile.conservationType}</span> (
                {thermalProfile.normativeReference})
              </div>
              <div className="text-slate-500 text-[11px]">
                Rango Óptimo: [{thermalProfile.optimalMin}°C a {thermalProfile.optimalMax}°C] | Límite Crítico: &gt;{' '}
                {thermalProfile.criticalMax}°C
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Incidents Alert Banner */}
      {activeIncidents.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-rose-500 text-white rounded-lg">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-rose-900">
                DESVIACIÓN TÉRMICA ACTIVA ({activeIncidents.length} Pendiente de Subsanación)
              </h4>
              <p className="text-xs text-rose-700 mt-0.5">
                El lote registra una lectura crítica de {activeIncidents[0].temperatureRead}°C (Límite crítico:{' '}
                {activeIncidents[0].temperatureLimit}°C). Registre subsanación técnica o rectificación auditable y luego
                emita la evaluación explícita de QA.
              </p>
            </div>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => handleOpenResolveModal(activeIncidents[0])}
            icon={<ShieldCheck className="w-4 h-4" />}
          >
            Registrar Subsanación / Rectificación
          </Button>
        </div>
      )}

      {/* Pending QA Evaluation Banner (Strict Option 2) */}
      {activeIncidents.length === 0 && pendingQaIncidents.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500 text-white rounded-lg">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-950">
                SUBSANACIÓN REGISTRADA — PENDIENTE DE EVALUACIÓN QA ({pendingQaIncidents.length})
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                El estado RESOLVED por sí solo no habilita certificación ni despacho. Un inspector QA autorizado debe
                evaluar explícitamente cada incidencia antes de restablecer la conformidad térmica.
              </p>
            </div>
          </div>
          {canEvaluateQa && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleOpenQaModal(pendingQaIncidents[0])}
              icon={<ClipboardCheck className="w-4 h-4" />}
            >
              Evaluar Conformidad QA
            </Button>
          )}
        </div>
      )}

      {selectedLot && (
        <div className="space-y-6">
          {/* Temperature Chart (Cronológico ASC + Fuente Única de Verdad) */}
          <ColdChainGraph
            logs={selectedLot.coldChainLogs}
            summary={effectiveSummary}
            thermalProfile={thermalProfile}
          />

          {/* Form + History Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: Manual Log Form */}
            <form
              onSubmit={handleAddLog}
              className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                <Plus className="w-4 h-4 text-[#0F6CBD]" />
                <h4 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  Nuevo Registro Manual de T°
                </h4>
              </div>

              <Input
                label="Temperatura Leída (°C)"
                type="text"
                inputMode="decimal"
                placeholder="Ej. -20.5"
                required
                value={tempInput}
                onChange={(e) => {
                  setTempInput(sanitizeDecimalInput(e.target.value, true));
                  if (tempValidationError) setTempValidationError(null);
                }}
                error={tempValidationError || undefined}
                helperText={
                  thermalProfile
                    ? `Norma ${thermalProfile.conservationType}: Óptimo ≤ ${thermalProfile.optimalMax}°C | Crítico > ${thermalProfile.criticalMax}°C`
                    : 'Rango admitido: -80.0°C a +60.0°C'
                }
              />

              <Input
                label="Ubicación / Cámara Frigorífica"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />

              <Input
                label="Inspector Responsable"
                required
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
              />

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                  Observaciones
                </label>
                <textarea
                  className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
                  rows={2}
                  value={obs}
                  onChange={(e) => setObs(e.target.value)}
                />
              </div>

              <Button
                variant="teal"
                size="md"
                type="submit"
                isLoading={isSubmitting}
                className="w-full"
                icon={<Send className="w-4 h-4" />}
              >
                Guardar Lectura de T°
              </Button>
            </form>

            {/* Right: Detailed Logs & Incidents Table */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
              <div>
                <h4 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-3">
                  Historial Inmutable de Lecturas Térmicas ({selectedLot.code})
                </h4>

                {selectedLot.coldChainLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">Sin registros manuales para este lote.</p>
                ) : (
                  <div className="overflow-x-auto mt-3">
                    <table className="w-full text-xs text-left text-slate-700">
                      <thead className="bg-slate-50 text-slate-600 uppercase font-semibold border-b border-slate-200">
                        <tr>
                          <th className="p-3">Fecha y Hora</th>
                          <th className="p-3">T° Original</th>
                          <th className="p-3">Cámara / Ubicación</th>
                          <th className="p-3">Responsable</th>
                          <th className="p-3">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedLot.coldChainLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/70">
                            <td className="p-3 font-mono">
                              {new Date(log.recordedAt).toLocaleDateString()} {log.time}
                            </td>
                            <td className="p-3">
                              <span className="font-bold font-mono text-[#0F6CBD] text-sm">{log.temperature}°C</span>
                              {log.rectifiedAsDataEntryError && log.rectifiedTemperature !== undefined && (
                                <span className="block text-[10px] font-semibold text-sky-700 mt-0.5">
                                  Rectificado (error digitación): {log.rectifiedTemperature}°C
                                </span>
                              )}
                            </td>
                            <td className="p-3">{log.location}</td>
                            <td className="p-3">{log.responsible}</td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  log.status === 'NORMAL'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : log.status === 'WARNING'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Incidents History with Explicit QA Evaluation */}
              {incidents.length > 0 && (
                <div className="border-t border-slate-200 pt-5">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-3 flex items-center justify-between">
                    <span>Incidencias Térmicas, Subsanaciones y Evaluación QA</span>
                    <span className="text-xs font-normal text-slate-500 font-mono">Total: {incidents.length}</span>
                  </h4>
                  <div className="space-y-3 mt-3">
                    {incidents.map((inc) => {
                      const isPendingQa =
                        inc.status === 'RESOLVED' && (!inc.qaDisposition || inc.qaDisposition === 'PENDING');
                      const isFavorable = inc.qaDisposition === 'FAVORABLE';
                      const isUnfavorable = inc.qaDisposition === 'DESFAVORABLE';

                      return (
                        <div
                          key={inc.id}
                          className={`p-3.5 rounded-lg border text-xs ${
                            isFavorable
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : isPendingQa
                              ? 'bg-amber-50/40 border-amber-200'
                              : 'bg-rose-50/40 border-rose-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                            <div className="flex items-center gap-2">
                              {isFavorable ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : isUnfavorable ? (
                                <XCircle className="w-4 h-4 text-rose-600" />
                              ) : (
                                <Clock className="w-4 h-4 text-amber-600" />
                              )}
                              <span>
                                {inc.incidentCategory === 'DATA_ENTRY_ERROR'
                                  ? `Error de digitación rectificado (${inc.temperatureRead}°C → ${inc.rectifiedTemperature}°C)`
                                  : `Desviación ${inc.temperatureRead}°C (Límite crítico: ${inc.temperatureLimit}°C)`}{' '}
                                — {inc.conservationType}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                                  inc.status === 'RESOLVED'
                                    ? 'bg-slate-100 text-slate-800 border border-slate-200'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {inc.status}
                              </span>
                              {inc.status === 'RESOLVED' && renderQaBadge(inc.qaDisposition)}
                            </div>
                          </div>

                          {inc.technicalJustification && (
                            <p className="mt-1.5 text-slate-700 italic">
                              <span className="font-semibold not-italic text-slate-900">Subsanación:</span>{' '}
                              {inc.technicalJustification}
                            </p>
                          )}

                          {inc.qaEvaluationNotes && (
                            <p className="mt-1 text-slate-700">
                              <span className="font-semibold text-slate-900">Evaluación QA ({inc.qaEvaluatedBy}):</span>{' '}
                              {inc.qaEvaluationNotes}
                            </p>
                          )}

                          <div className="mt-2.5 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
                            <span>Reportado: {new Date(inc.createdAt).toLocaleString()}</span>
                            <div className="flex items-center gap-2">
                              {inc.resolvedBy && <span>Subsanado por: {inc.resolvedBy}</span>}
                              {(inc.status === 'ACTIVE' || inc.status === 'UNDER_REVIEW') && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenResolveModal(inc)}
                                >
                                  Subsanar / Rectificar
                                </Button>
                              )}
                              {isPendingQa && canEvaluateQa && (
                                <Button
                                  variant="teal"
                                  size="sm"
                                  onClick={() => handleOpenQaModal(inc)}
                                  icon={<ClipboardCheck className="w-3.5 h-3.5" />}
                                >
                                  Evaluar QA
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Subsanación Técnica / Rectificación de Digitación */}
      {isResolveModalOpen && selectedIncident && (
        <Modal
          isOpen={isResolveModalOpen}
          onClose={() => setIsResolveModalOpen(false)}
          title="Registro de Subsanación Técnica / Rectificación (Paso 1 de 2)"
        >
          <form onSubmit={handleResolveIncident} className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
              <div className="font-bold text-slate-900">Datos de la Incidencia:</div>
              <div>
                Lote: <span className="font-mono font-bold text-[#0F6CBD]">{selectedLot.code}</span> | T° Original:{' '}
                <span className="font-bold text-rose-600">{selectedIncident.temperatureRead}°C</span> (Límite:{' '}
                {selectedIncident.temperatureLimit}°C)
              </div>
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1">
                Regla estricta: El estado RESOLVED registra la subsanación pero queda <strong>pendiente de evaluación explícita QA</strong> antes de habilitar certificación o despacho.
              </div>
            </div>

            {resolveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                {resolveError}
              </div>
            )}

            <Select
              label="Tipo de Clasificación *"
              value={incidentCategory}
              onChange={(e) => setIncidentCategory(e.target.value as ColdChainIncidentCategory)}
              options={[
                { value: 'THERMAL_DEVIATION', label: 'Desviación térmica real (requiere lectura NORMAL posterior)' },
                { value: 'DATA_ENTRY_ERROR', label: 'Error de digitación (preserva lectura original y registra rectificación)' },
              ]}
            />

            {incidentCategory === 'DATA_ENTRY_ERROR' && (
              <Input
                label="Temperatura Real Verificada (°C) *"
                type="text"
                inputMode="decimal"
                placeholder="Ej. -20.5"
                required
                value={rectifiedTempInput}
                onChange={(e) => setRectifiedTempInput(sanitizeDecimalInput(e.target.value, true))}
                helperText="La lectura original permanecerá inmutable en auditoría."
              />
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Justificación Técnica (Mínimo 15 caracteres) *
              </label>
              <textarea
                required
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
                rows={3}
                placeholder="Detalle causa raíz, evidencia verificada en termógrafo patrón o acciones correctivas realizadas..."
                value={techJustification}
                onChange={(e) => setTechJustification(e.target.value)}
              />
            </div>

            <Input
              label="Acciones Correctivas Tomadas"
              value={actionsTaken}
              onChange={(e) => setActionsTaken(e.target.value)}
            />

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" size="md" type="button" onClick={() => setIsResolveModalOpen(false)}>
                Cancelar
              </Button>
              <Button variant="primary" size="md" type="submit" isLoading={isResolving} icon={<ShieldCheck className="w-4 h-4" />}>
                Registrar Subsanación
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal 2: Evaluación Explícita por QA Autorizado */}
      {isQaModalOpen && qaIncident && (
        <Modal
          isOpen={isQaModalOpen}
          onClose={() => setIsQaModalOpen(false)}
          title="Evaluación Explícita de Conformidad Térmica (QA Autorizado)"
        >
          <form onSubmit={handleQaEvaluate} className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
              <div>
                Lote: <span className="font-mono font-bold text-[#0F6CBD]">{selectedLot.code}</span> | Incidencia #{qaIncident.id}
              </div>
              <div>
                Lectura original: <span className="font-bold text-rose-600">{qaIncident.temperatureRead}°C</span> | Categoría:{' '}
                <span className="font-mono font-semibold">{qaIncident.incidentCategory || 'THERMAL_DEVIATION'}</span>
              </div>
              {qaIncident.technicalJustification && (
                <div className="italic text-slate-600">Subsanación: {qaIncident.technicalJustification}</div>
              )}
            </div>

            {qaError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">{qaError}</div>
            )}

            <Select
              label="Dictamen Sanitario QA *"
              value={qaDisposition}
              onChange={(e) => setQaDisposition(e.target.value as 'FAVORABLE' | 'DESFAVORABLE')}
              options={[
                { value: 'FAVORABLE', label: 'FAVORABLE — Producto inocuo y cadena de frío estabilizada' },
                { value: 'DESFAVORABLE', label: 'DESFAVORABLE — Mantener bloqueo sanitario del lote' },
              ]}
            />

            {qaDisposition === 'DESFAVORABLE' && (
              <label className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rejectLotOnUnfavorable}
                  onChange={(e) => setRejectLotOnUnfavorable(e.target.checked)}
                />
                <span>Marcar rechazo definitivo del lote (estado REJECTED) por compromiso irreversible de inocuidad.</span>
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
                Sustento de Evaluación QA (Mínimo 15 caracteres) *
              </label>
              <textarea
                required
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
                rows={3}
                placeholder="Documente la evaluación sanitaria QA, verificación de temperatura estabilizada y decisión sobre inocuidad..."
                value={qaNotes}
                onChange={(e) => setQaNotes(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" size="md" type="button" onClick={() => setIsQaModalOpen(false)}>
                Cancelar
              </Button>
              <Button
                variant={qaDisposition === 'FAVORABLE' ? 'teal' : 'danger'}
                size="md"
                type="submit"
                isLoading={isEvaluatingQa}
                icon={<ClipboardCheck className="w-4 h-4" />}
              >
                Confirmar Evaluación QA ({qaDisposition})
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
