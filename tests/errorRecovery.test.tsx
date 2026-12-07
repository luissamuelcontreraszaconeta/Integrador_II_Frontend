import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ErrorBoundary } from '../src/components/errors/ErrorBoundary';
import { GlobalErrorRecoveryView } from '../src/components/errors/GlobalErrorRecoveryView';
import { IncidentErrorPanel } from '../src/components/support/IncidentErrorPanel';
import { loadSafeIncidentDraft } from '../src/components/support/ReportIncidentModal';
import { sanitizeErrorMessage } from '../src/services/errorBus';
import { incidentService } from '../src/services/incidentService';

vi.mock('../src/context/LotContext', () => ({
  useLots: () => ({ lots: [] }),
}));

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { id: 1, name: 'Ana QA', email: 'qa@exportrace.pe', role: 'QA' },
    currentRole: 'QA',
  }),
}));

describe('BR-UAT-07 — Recuperación global ante errores, ErrorBoundary y T01–T10', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('exportrace_jwt_token', 'fake-jwt-token');
    localStorage.setItem(
      'exportrace_auth_user',
      JSON.stringify({ id: 1, name: 'Ana QA', email: 'qa@exportrace.pe', role: 'QA' })
    );
  });

  it('sanitiza stack traces, tokens Bearer y fragmentos SQL antes de mostrar al usuario', () => {
    const raw =
      'Error cargando datos con Bearer eyJhbGciOiJIUzI1NiJ9.abc.def\n    at LotService.find(LotService.java:42)';
    const clean = sanitizeErrorMessage(raw);
    expect(clean).not.toContain('eyJhbGci');
    expect(clean).not.toContain('LotService.java:42');
    expect(clean).toContain('[REDACTED]');

    const sqlMsg = sanitizeErrorMessage('SELECT * FROM users WHERE password=123');
    expect(sqlMsg).not.toContain('SELECT * FROM');
  });

  it('T01: IncidentErrorPanel oculta el botón de reporte contextual para validaciones simples', () => {
    render(
      <IncidentErrorPanel
        message="El peso neto es obligatorio."
        httpStatus={400}
        fieldErrors={{ pesoNetoKg: 'Debe ser mayor a 0' }}
      />
    );
    expect(screen.queryByText(/Reportar esta incidencia/i)).not.toBeInTheDocument();
  });

  it('T05 & T08: GlobalErrorRecoveryView permite reportar un HTTP 500 con confirmación local/Jira y RETRY_PENDING', async () => {
    const createSpy = vi.spyOn(incidentService, 'createIncident').mockResolvedValue({
      id: 99,
      code: 'INC-2026-0099',
      category: 'LOTS',
      categoryCode: 'CAT-03',
      categoryLabel: 'Lotes',
      summary: '[LOTES] Algo salió mal en el servidor de ExporTrace',
      description: 'Reporte contextual',
      impact: 'HIGH',
      urgency: 'HIGH',
      priority: 'P1_CRITICAL',
      priorityLabel: 'P1 — Crítica',
      status: 'REPORTED',
      statusLabel: 'Reportada',
      reporterUsername: 'Ana QA',
      reporterRole: 'QA',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      syncStatus: 'RETRY_PENDING',
      jiraIssueKey: null,
      slaBreached: false,
      slaAuthority: 'LOCAL_ESTIMATE',
    });

    render(
      <GlobalErrorRecoveryView
        httpStatus={500}
        errorCode="INTERNAL_SERVER_ERROR"
        correlationId="err-1234567890ab"
        message="Ocurrió un error interno inesperado."
        module="LOTES"
        route="/lots/10"
      />
    );

    expect(screen.getByText(/HTTP 500/i)).toBeInTheDocument();
    expect(screen.getByText(/Ref: err-1234567890ab/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Impacto en la operación/i), { target: { value: 'HIGH' } });
    fireEvent.change(screen.getByLabelText(/Puedes continuar con tu trabajo/i), {
      target: { value: 'NO_PUEDE_CONTINUAR' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar reporte de incidencia/i }));

    await waitFor(() => {
      expect(screen.getByTestId('recovery-incident-success')).toBeInTheDocument();
    });
    expect(screen.getByText(/INC-2026-0099/)).toBeInTheDocument();
    expect(createSpy).toHaveBeenCalledTimes(1);
    // Verifica que se envió clave de idempotencia
    expect(createSpy.mock.calls[0][2]).toMatch(/^idem-/);
  });

  it('T06 & T07: GlobalErrorRecoveryView activa contingencia Jira ante indisponibilidad total (HTTP 503 / Backend caído)', () => {
    render(
      <GlobalErrorRecoveryView
        httpStatus={503}
        errorCode="DB_UNAVAILABLE"
        message="El servicio de base de datos no está disponible temporalmente."
      />
    );

    expect(screen.getByTestId('recovery-backend-down')).toBeInTheDocument();
    expect(screen.getByTestId('jira-contingency-card')).toBeInTheDocument();
    const jiraLinks = screen.getAllByRole('link', { name: /Portal/i });
    expect(jiraLinks.length).toBeGreaterThan(0);
    expect(jiraLinks[0]).toHaveAttribute('href', expect.stringContaining('atlassian.net'));
  });

  it('T09: ErrorBoundary intercepta un crash de render React y se recupera al cambiar resetKey', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const CrashingChild: React.FC<{ shouldCrash: boolean }> = ({ shouldCrash }) => {
      if (shouldCrash) {
        throw new Error('Crash simulado de render');
      }
      return <div data-testid="healthy-module">Módulo operativo</div>;
    };

    const { rerender } = render(
      <ErrorBoundary scope="module" resetKey="/lots">
        <CrashingChild shouldCrash />
      </ErrorBoundary>
    );

    expect(screen.getByTestId('global-error-recovery-view')).toBeInTheDocument();
    expect(screen.getByText(/ERROR DE INTERFAZ/i)).toBeInTheDocument();

    rerender(
      <ErrorBoundary scope="module" resetKey="/dashboard">
        <CrashingChild shouldCrash={false} />
      </ErrorBoundary>
    );

    expect(screen.getByTestId('healthy-module')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('T10: loadSafeIncidentDraft aísla borradores por usuario y descarta borradores de otro correo', () => {
    sessionStorage.setItem(
      'exportrace_pending_incident_draft_v1',
      JSON.stringify({
        ownerEmail: 'usuarioA@exportrace.pe',
        category: 'LOTS',
        summary: 'Borrador privado de Usuario A',
        description: 'Detalle confidencial',
        additionalNotes: '',
        impact: 'HIGH',
        workContinuity: 'NO_PUEDE_CONTINUAR',
        relatedLotId: '',
        isContextualMode: false,
        savedAt: new Date().toISOString(),
      })
    );

    // El mismo usuario recupera su borrador
    const restoredForA = loadSafeIncidentDraft('usuarioA@exportrace.pe');
    expect(restoredForA?.summary).toBe('Borrador privado de Usuario A');

    // Otro usuario NO debe ver el borrador y se limpia automáticamente
    const restoredForB = loadSafeIncidentDraft('usuarioB@exportrace.pe');
    expect(restoredForB).toBeNull();
    expect(sessionStorage.getItem('exportrace_pending_incident_draft_v1')).toBeNull();
  });

  it('T02: IncidentErrorPanel ante HTTP 403 Forbidden muestra aviso sanitizado y permite reportar bloqueo', () => {
    render(
      <IncidentErrorPanel
        title="Acceso denegado"
        message="Acceso denegado: No posee los permisos requeridos para ejecutar esta acción."
        httpStatus={403}
        errorCode="ACCESS_DENIED"
        module="LOTES"
        route="/lots/10"
      />
    );
    expect(screen.getByText(/HTTP 403/i)).toBeInTheDocument();
    expect(screen.getByText(/No posee los permisos requeridos/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reportar esta incidencia/i })).toBeInTheDocument();
  });

  it('T03: IncidentErrorPanel ante HTTP 404 Not Found muestra estado honesto con referencia y reporte contextual', () => {
    render(
      <IncidentErrorPanel
        title="Documento no disponible"
        message="El documento solicitado no tiene un archivo físico disponible para descarga."
        httpStatus={404}
        errorCode="FILE_NOT_FOUND"
        technicalRequestId="err-doc404abc"
        module="LOTES"
        route="/lots/10"
      />
    );
    expect(screen.getByText(/HTTP 404/i)).toBeInTheDocument();
    expect(screen.getByText(/ID: err-doc404abc/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reportar esta incidencia/i })).toBeInTheDocument();
  });

  it('T04: IncidentErrorPanel ante HTTP 409 Conflicto de concurrencia ofrece Reintentar/Actualizar y Reportar', () => {
    const onRetry = vi.fn();
    render(
      <IncidentErrorPanel
        title="Conflicto al actualizar lote"
        message="El lote fue modificado por otro usuario. Actualice la información antes de volver a guardar."
        httpStatus={409}
        errorCode="OPTIMISTIC_LOCK_CONFLICT"
        module="LOTES"
        route="/lots/10"
        onRetry={onRetry}
      />
    );
    expect(screen.getByText(/HTTP 409/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Reportar esta incidencia/i })).toBeInTheDocument();
  });

  it('Root ErrorBoundary funciona completamente autónomo incluso si falla el Layout o el módulo de soporte sin sesión', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.clear();

    const BrokenRootLayout: React.FC = () => {
      throw new Error('Crash total en AppLayout / SupportProvider');
    };

    render(
      <ErrorBoundary scope="root">
        <BrokenRootLayout />
      </ErrorBoundary>
    );

    expect(screen.getByTestId('global-error-recovery-view')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recargar aplicación/i })).toBeInTheDocument();
    expect(screen.getByTestId('jira-contingency-card')).toBeInTheDocument();
    expect(screen.getByText(/Sesión no iniciada o expirada/i)).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
