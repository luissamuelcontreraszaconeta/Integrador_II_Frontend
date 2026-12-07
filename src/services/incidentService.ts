import { apiRequest } from './apiClient';
import { API_BASE_URL } from './apiConfig';
import {
  CreateIncidentRequest,
  IncidentDTO,
  SupportAttachmentVisibility,
} from '../types/incident';

export const incidentService = {
  /**
   * POST /api/incidents
   * Registra una nueva incidencia (manual o contextual) con cálculo automático de urgencia y prioridad en backend.
   * Si se adjuntan uno o múltiples archivos/capturas, envía multipart/form-data (hasta 5 evidencias).
   */
  createIncident: async (
    request: CreateIncidentRequest,
    fileOrFiles?: File | File[] | null,
    idempotencyKey?: string,
    visibility?: SupportAttachmentVisibility
  ): Promise<IncidentDTO> => {
    const extraHeaders: Record<string, string> = idempotencyKey
      ? { 'X-Idempotency-Key': idempotencyKey }
      : {};

    const files = Array.isArray(fileOrFiles)
      ? fileOrFiles.filter(Boolean)
      : fileOrFiles
        ? [fileOrFiles]
        : [];

    if (files.length > 0) {
      const formData = new FormData();
      formData.append(
        'request',
        new Blob([JSON.stringify(request)], { type: 'application/json' })
      );
      files.forEach((f) => formData.append('files', f));
      if (visibility) {
        formData.append('visibility', visibility);
      }
      return apiRequest<IncidentDTO>('/incidents', {
        method: 'POST',
        headers: extraHeaders,
        body: formData,
      });
    }

    return apiRequest<IncidentDTO>('/incidents', {
      method: 'POST',
      headers: extraHeaders,
      body: JSON.stringify(request),
    });
  },

  /**
   * POST /api/incidents/{id}/attachments
   * Adjunta una o múltiples evidencias a una incidencia existente.
   */
  uploadAttachments: async (
    id: number,
    files: File[],
    visibility?: SupportAttachmentVisibility
  ): Promise<IncidentDTO> => {
    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    if (visibility) {
      formData.append('visibility', visibility);
    }
    return apiRequest<IncidentDTO>(`/incidents/${id}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  /**
   * POST /api/incidents/{id}/attachment (retrocompatible 1 archivo)
   */
  uploadAttachment: async (id: number, file: File): Promise<IncidentDTO> => {
    return incidentService.uploadAttachments(id, [file]);
  },

  /**
   * GET /api/incidents/{id}/attachments/{attachmentId}/download (o legacy /attachment)
   * Descarga una evidencia adjunta con autenticación JWT.
   */
  downloadAttachment: async (
    id: number,
    fallbackFilename = 'evidencia-incidencia.png',
    attachmentId?: number
  ): Promise<void> => {
    const token = localStorage.getItem('exportrace_jwt_token');
    const path = attachmentId
      ? `${API_BASE_URL}/incidents/${id}/attachments/${attachmentId}/download`
      : `${API_BASE_URL}/incidents/${id}/attachment`;
    const response = await fetch(path, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error(`No se pudo descargar el adjunto (HTTP ${response.status}).`);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fallbackFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  },

  /**
   * GET /api/incidents/my
   * Obtiene únicamente las incidencias reportadas por el usuario autenticado.
   */
  getMyIncidents: async (): Promise<IncidentDTO[]> => {
    return apiRequest<IncidentDTO[]>('/incidents/my');
  },

  /**
   * GET /api/incidents/{id}
   * Obtiene el detalle de una incidencia (aislado por propietario o rol administrativo).
   */
  getIncidentById: async (id: number): Promise<IncidentDTO> => {
    return apiRequest<IncidentDTO>(`/incidents/${id}`);
  },

  /**
   * POST /api/admin/incidents/{id}/retry-sync
   * Reintenta manualmente la sincronización hacia Jira Service Management (exclusivo ADMINISTRADOR y SUPERADMIN).
   */
  retryIncidentSync: async (id: number): Promise<IncidentDTO> => {
    return apiRequest<IncidentDTO>(`/admin/incidents/${id}/retry-sync`, {
      method: 'POST',
    });
  },
};
