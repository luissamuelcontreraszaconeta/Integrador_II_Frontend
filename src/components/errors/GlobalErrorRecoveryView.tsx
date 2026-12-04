import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  Home,
  Copy,
  Check,
  ExternalLink,
  LifeBuoy,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  WifiOff,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { IncidentPriorityBadge } from '../support/IncidentPriorityBadge';
import { IncidentStatusBadge } from '../support/IncidentStatusBadge';
import { incidentService } from '../../services/incidentService';
import { JIRA_PORTAL_PUBLIC_URL } from '../../services/apiConfig';
import { authService } from '../../auth/auth.service';
import { ApiError } from '../../services/apiClient';
import {
  generateClientCorrelationId,
  sanitizeErrorMessage,
} from '../../services/errorBus';
import {
  CreateIncidentRequest,
  IncidentCategory,
  IncidentDTO,
  IncidentImpact,
  WorkContinuity,
  INCIDENT_CATEGORY_OPTIONS,
  INCIDENT_SLA_ESTIMATE_TARGETS,
  JIRA_SYNC_USER_MESSAGES,
  inferCategoryFromContext,
  inferModuleFromRoute,
  previewCalculatedPriority,
} from '../../types/incident';

export interface GlobalErrorRecoveryViewProps {
  title?: string;
  message?: string;
  httpStatus?: number;
  errorCode?: string;
  correlationId?: string;
  module?: string;
  route?: string;
  actionAttempted?: string;
  isNetworkError?: boolean;
  isRenderCrash?: boolean;
  scope?: 'root' | 'module';
  onRetry?: () => void;
  onNavigate?: (path: string) => void;
}

export const GlobalErrorRecoveryView: React.FC<GlobalErrorRecoveryViewProps> = ({
  title,
  message,
  httpStatus,
  errorCode,
  correlationId,
  module,
  route,
  actionAttempted,
  isNetworkError = false,
  isRenderCrash = false,
  scope = 'module',
  onRetry,
  onNavigate,
}) => {
  const currentUser = useMemo(() => {
    try {
      return authService.getCurrentUser();
    } catch {
      return null;
    }
  }, []);

  const isAuthenticated = Boolean(currentUser && authService.getToken());
  const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const resolvedRoute =
    route || (typeof window !== 'undefined' ? window.location.pathname : '/dashboard');
  const resolvedModule = module || inferModuleFromRoute(resolvedRoute) || 'SISTEMA';
  const resolvedCorrelationId = useMemo(
    () => correlationId || generateClientCorrelationId(isRenderCrash ? 'ui' : 'err'),
    [correlationId, isRenderCrash]
  );
  const resolvedTimestamp = useMemo(() => new Date().toISOString(), []);
  const sanitizedMsg = sanitizeErrorMessage(message);

  const isInitiallyUnavailable =
    isBrowserOffline ||
    isNetworkError ||
    httpStatus === 0 ||
    httpStatus === 502 ||
    httpStatus === 503 ||
    httpStatus === 504;

  const resolvedTitle =
    title ||
    (isBrowserOffline
      ? 'Sin conexión a internet'
      : isInitiallyUnavailable
      ? 'El servicio de ExporTrace no está disponible temporalmente'
      : isRenderCrash
      ? 'Ocurrió un error inesperado al mostrar esta vista'
      : httpStatus === 500
      ? 'Algo salió mal en el servidor de ExporTrace'
      : 'No se pudo completar la operación');

  const statusBadgeText = isBrowserOffline
    ? 'SIN CONEXIÓN'
    : isRenderCrash
    ? 'ERROR DE INTERFAZ'
    : httpStatus
    ? `HTTP ${httpStatus}`
    : errorCode || 'ERROR DEL SISTEMA';

  const [showTechDetails, setShowTechDetails] = useState(false);
  const [copiedDetails, setCopiedDetails] = useState(false);

  // Integrated Contextual Incident Report Form State
  const [category, setCategory] = useState<IncidentCategory>(() =>
    inferCategoryFromContext(resolvedModule, resolvedRoute, httpStatus)
  );
  const [summary, setSummary] = useState<string>(() =>
    `[${resolvedModule}] ${resolvedTitle}`.slice(0, 200)
  );
  const [notes, setNotes] = useState('');
  const [impact, setImpact] = useState<IncidentImpact | ''>(
    httpStatus && httpStatus >= 500 ? 'HIGH' : isRenderCrash ? 'HIGH' : ''
  );
  const [workContinuity, setWorkContinuity] = useState<WorkContinuity | ''>('');
  const [includeTechnicalContext, setIncludeTechnicalContext] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitState, setSubmitState] = useState<'IDLE' | 'SUBMITTING' | 'SUCCESS' | 'BACKEND_DOWN'>(
    isInitiallyUnavailable ? 'BACKEND_DOWN' : 'IDLE'
  );
  const [createdIncident, setCreatedIncident] = useState<IncidentDTO | null>(null);
  const idempotencyKey = useMemo(() => generateClientCorrelationId('idem'), []);

  const previewPriority = previewCalculatedPriority(impact, workContinuity);

  const buildTechnicalSummaryText = () =>
    [
      '=== FICHA TÉCNICA SANITIZADA EXPORTRACE ===',
      `Fecha / Hora      : ${resolvedTimestamp}`,
      `Referencia (ID)   : ${resolvedCorrelationId}`,
      `Estado / Código   : ${statusBadgeText}${errorCode ? ` [${errorCode}]` : ''}`,
      `Módulo / Ruta     : ${resolvedModule} (${resolvedRoute})`,
      `Usuario / Rol     : ${currentUser?.name || currentUser?.email || 'No autenticado'} (${currentUser?.role || 'N/A'})`,
      `Acción intentada  : ${actionAttempted || 'Visualización / operación en módulo activo'}`,
      `Mensaje sanitizado: ${sanitizedMsg}`,
      notes.trim() ? `Notas del usuario : ${notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

  const handleCopyDetails = async () => {
    try {
      await navigator.clipboard.writeText(buildTechnicalSummaryText());
      setCopiedDetails(true);
      setTimeout(() => setCopiedDetails(false), 3000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const handleGoHome = () => {
    const target = currentUser?.role
      ? authService.getInitialRouteByRole(currentUser.role)
      : '/dashboard';
    if (onNavigate) {
      onNavigate(target);
    } else if (typeof window !== 'undefined') {
      window.location.href = target;
    }
  };

  const handleSubmitContextualIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitState === 'SUBMITTING') return;
    setFormError(null);

    if (!summary.trim() || summary.trim().length < 5) {
      setFormError('Ingresa un título breve de al menos 5 caracteres.');
      return;
    }
    if (!impact) {
      setFormError('Selecciona el nivel de impacto para calcular la prioridad.');
      return;
    }
    if (!workContinuity) {
      setFormError('Indica si puedes continuar con tu trabajo.');
      return;
    }

    setSubmitState('SUBMITTING');

    const baseDesc = [
      `Reporte contextual desde pantalla de recuperación (${resolvedModule} — ${resolvedRoute}).`,
      includeTechnicalContext ? `Diagnóstico sanitizado: ${sanitizedMsg}` : '',
      notes.trim() ? `Detalle adicional del usuario: ${notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const payload: CreateIncidentRequest = {
      category,
      summary: summary.trim(),
      description: baseDesc.length >= 10 ? baseDesc : `${baseDesc} - Incidencia reportada en ExporTrace.`,
      impact,
      workContinuity,
      route: resolvedRoute,
      module: resolvedModule,
      source: 'CONTEXTUAL_ERROR',
      ...(includeTechnicalContext
        ? {
            actionAttempted: actionAttempted || resolvedTitle,
            httpStatus,
            errorCode: errorCode || (isRenderCrash ? 'FRONTEND_RENDER_CRASH' : undefined),
            technicalRequestId: resolvedCorrelationId,
            sanitizedErrorMessage: sanitizedMsg,
          }
        : {}),
    };

    try {
      const created = await incidentService.createIncident(payload, null, idempotencyKey);
      setCreatedIncident(created);
      setSubmitState('SUCCESS');
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      const unavailable =
        Boolean(apiErr?.isNetworkError) ||
        apiErr?.status === 0 ||
        apiErr?.status === 502 ||
        apiErr?.status === 503 ||
        apiErr?.status === 504;

      if (unavailable) {
        setSubmitState('BACKEND_DOWN');
      } else {
        setSubmitState('IDLE');
        setFormError(
          sanitizeErrorMessage(apiErr?.message) ||
            'No se pudo registrar la incidencia automáticamente. Puedes usar el Portal de Soporte Jira.'
        );
      }
    }
  };

  return (
    <div
      role="alert"
      data-testid="global-error-recovery-view"
      className={`${
        scope === 'root' ? 'min-h-screen bg-[#F8FAFC] p-4 sm:p-8 flex items-center justify-center' : 'py-4'
      }`}
    >
      <div className="w-full max-w-5xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Top institutional banner */}
        <div className="bg-[#0F4C81] text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {isBrowserOffline || isInitiallyUnavailable ? (
                <WifiOff className="w-5 h-5 text-white" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-300" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-mono font-bold tracking-wide">
                  {statusBadgeText}
                </span>
                <span className="text-[11px] font-mono text-sky-100">
                  Ref: {resolvedCorrelationId}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold leading-snug">{resolvedTitle}</h1>
              <p className="text-xs text-sky-100/90 mt-0.5">
                Los registros previamente guardados en ExporTrace permanecen seguros. Puedes reintentar o reportar este evento directamente a soporte.
              </p>
            </div>
          </div>
        </div>

        {/* 2-Column Content */}
        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left column: Recovery actions + diagnostics + Jira contingency */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl bg-rose-50/80 border border-rose-200 text-xs text-rose-900 space-y-1.5">
              <p className="font-bold text-rose-950">Qué ocurrió</p>
              <p className="leading-relaxed">{sanitizedMsg}</p>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Acciones de recuperación
              </p>
              <div className="flex flex-wrap gap-2.5">
                {onRetry && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={onRetry}
                    icon={<RefreshCw className="w-4 h-4" />}
                  >
                    Reintentar
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGoHome}
                  icon={<Home className="w-4 h-4" />}
                >
                  Volver al panel principal
                </Button>
                {(scope === 'root' || isRenderCrash) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => window.location.reload()}
                    icon={<RefreshCw className="w-4 h-4" />}
                  >
                    Recargar aplicación
                  </Button>
                )}
              </div>
            </div>

            {/* Collapsible sanitized technical details */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTechDetails((prev) => !prev)}
                className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <span>Detalles técnicos sanitizados</span>
                {showTechDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showTechDetails && (
                <div className="p-3.5 bg-white text-[11px] font-mono text-slate-600 space-y-1 border-t border-slate-200">
                  <div><strong>Módulo:</strong> {resolvedModule}</div>
                  <div><strong>Ruta:</strong> {resolvedRoute}</div>
                  <div><strong>Referencia:</strong> {resolvedCorrelationId}</div>
                  <div><strong>Hora:</strong> {new Date(resolvedTimestamp).toLocaleString('es-PE')}</div>
                  {errorCode && <div><strong>Código:</strong> {errorCode}</div>}
                </div>
              )}
              <div className="px-3.5 py-2 bg-slate-50/70 border-t border-slate-200 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyDetails}
                  icon={copiedDetails ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                >
                  {copiedDetails ? '¡Ficha copiada!' : 'Copiar detalles técnicos'}
                </Button>
              </div>
            </div>

            {/* Always-available Jira External Contingency Card */}
            <div
              data-testid="jira-contingency-card"
              className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2.5 text-xs"
            >
              <div className="flex items-center gap-2 font-bold text-[#0F4C81]">
                <LifeBuoy className="w-4 h-4 shrink-0" />
                <span>Canal de contingencia (Portal de Soporte Jira)</span>
              </div>
              <p className="text-slate-600 leading-relaxed">
                Si el servicio de ExporTrace no responde o no puedes iniciar sesión, copia la ficha técnica y registra el ticket directamente en nuestra mesa de ayuda.
              </p>
              <a
                href={JIRA_PORTAL_PUBLIC_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-[#0F4C81] border border-sky-300 font-semibold transition-colors"
              >
                <span>Abrir Portal de Soporte Jira</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Right column: Integrated Contextual Incident Report */}
          <div className="lg:col-span-7 border border-slate-200 rounded-xl p-5 bg-slate-50/40">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <LifeBuoy className="w-4 h-4 text-[#0F6CBD]" />
                  Reportar esta incidencia a Soporte TI
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  El contexto del error ya fue precargado. Priorización automática P1–P4 según impacto y continuidad.
                </p>
              </div>
            </div>

            {submitState === 'SUCCESS' && createdIncident ? (
              <div className="space-y-4" role="status" data-testid="recovery-incident-success">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-900 space-y-1">
                    <p className="font-bold text-sm">Incidencia registrada correctamente</p>
                    <p>
                      Código asignado: <strong className="font-mono">{createdIncident.code}</strong>
                      {createdIncident.jiraIssueKey && (
                        <>
                          {' '}• Ticket Jira: <strong className="font-mono">{createdIncident.jiraIssueKey}</strong>
                        </>
                      )}
                    </p>
                    <p>
                      {JIRA_SYNC_USER_MESSAGES[createdIncident.syncStatus] ||
                        'Registrada en ExporTrace (pendiente de envío a mesa de ayuda).'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-lg border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <IncidentPriorityBadge priority={createdIncident.priority} />
                    <IncidentStatusBadge status={createdIncident.status} />
                  </div>
                  <span className="text-slate-600">
                    SLA objetivo: {INCIDENT_SLA_ESTIMATE_TARGETS[createdIncident.priority].summaryLabel}
                  </span>
                </div>
                {onNavigate && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => onNavigate(`/support/incidents/${createdIncident.id}`)}
                    >
                      Ver en Mis Incidencias
                    </Button>
                  </div>
                )}
              </div>
            ) : !isAuthenticated ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-bold">Sesión no iniciada o expirada</p>
                <p>
                  Para registrar automáticamente la incidencia dentro de ExporTrace necesitas una sesión activa. Puedes copiar los detalles técnicos y usar el <strong>Portal de Soporte Jira</strong> en el panel izquierdo.
                </p>
              </div>
            ) : submitState === 'BACKEND_DOWN' ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-3" data-testid="recovery-backend-down">
                <p className="font-bold">
                  El servicio de registro de incidencias no responde en este momento.
                </p>
                <p>
                  Copia la ficha técnica sanitizada y abre el Portal de Soporte Jira, o intenta enviar nuevamente si la conexión se ha restablecido.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSubmitState('IDLE')}
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                  >
                    Intentar envío en ExporTrace
                  </Button>
                  <a
                    href={JIRA_PORTAL_PUBLIC_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C81] text-white text-xs font-semibold hover:bg-[#0d3f6b]"
                  >
                    <span>Abrir Portal Jira</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitContextualIncident} className="space-y-3.5 text-xs">
                {formError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rec-category" className="block font-semibold text-slate-700 mb-1">
                      Categoría *
                    </label>
                    <select
                      id="rec-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as IncidentCategory)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                    >
                      {INCIDENT_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rec-summary" className="block font-semibold text-slate-700 mb-1">
                      Título de la incidencia *
                    </label>
                    <input
                      id="rec-summary"
                      type="text"
                      value={summary}
                      maxLength={200}
                      onChange={(e) => setSummary(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="rec-impact" className="block font-semibold text-slate-700 mb-1">
                      Impacto en la operación *
                    </label>
                    <select
                      id="rec-impact"
                      value={impact}
                      onChange={(e) => setImpact(e.target.value as IncidentImpact)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="">Selecciona impacto...</option>
                      <option value="HIGH">ALTO — Afecta proceso crítico o varios usuarios</option>
                      <option value="MEDIUM">MEDIO — Existe alternativa temporal</option>
                      <option value="LOW">BAJO — Función secundaria</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="rec-continuity" className="block font-semibold text-slate-700 mb-1">
                      ¿Puedes continuar con tu trabajo? *
                    </label>
                    <select
                      id="rec-continuity"
                      value={workContinuity}
                      onChange={(e) => setWorkContinuity(e.target.value as WorkContinuity)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="">Selecciona continuidad...</option>
                      <option value="NO_PUEDE_CONTINUAR">NO puedo continuar (Urgencia ALTA)</option>
                      <option value="CONTINUA_PARCIALMENTE">Puedo continuar parcialmente (Urgencia MEDIA)</option>
                      <option value="PUEDE_CONTINUAR">Sí, puedo continuar (Urgencia BAJA)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="rec-notes" className="block font-semibold text-slate-700 mb-1">
                    Qué estabas haciendo (Opcional)
                  </label>
                  <textarea
                    id="rec-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Añade contexto breve para agilizar la atención de soporte..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900"
                  />
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTechnicalContext}
                    onChange={(e) => setIncludeTechnicalContext(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F6CBD]"
                  />
                  <span>Incluir detalles técnicos sanitizados (módulo, ruta, estado HTTP y referencia {resolvedCorrelationId})</span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center gap-2 text-[11px] text-slate-600">
                    <ShieldCheck className="w-4 h-4 text-[#0F6CBD]" />
                    {previewPriority ? (
                      <span className="flex items-center gap-1.5">
                        Prioridad estimada: <IncidentPriorityBadge priority={previewPriority} size="sm" />
                      </span>
                    ) : (
                      <span>Prioridad P1–P4 calculada automáticamente en servidor.</span>
                    )}
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={submitState === 'SUBMITTING'}
                    icon={<Send className="w-3.5 h-3.5" />}
                  >
                    Enviar reporte de incidencia
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
