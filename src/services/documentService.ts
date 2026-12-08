import { apiRequest, ApiError } from './apiClient';
import { API_BASE_URL } from './apiConfig';
import { authService } from '../auth/auth.service';
import {
  DocumentAvailabilityStatus,
  DocumentIntegrityStatus,
  DocumentLifecycleStatus,
  LotDocument,
} from '../types/lot';

export interface DocumentVerificationResult {
  documentId: number;
  name: string;
  documentStatus?: DocumentLifecycleStatus;
  availabilityStatus: DocumentAvailabilityStatus;
  integrityStatus: DocumentIntegrityStatus;
  registeredSha256?: string | null;
  computedSha256?: string | null;
  message: string;
}

const TOKEN_KEY = 'exportrace_jwt_token';

function extractFilenameFromContentDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utf8Match = header.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].replace(/["']/g, ''));
    } catch {
      return utf8Match[1].replace(/["']/g, '');
    }
  }
  const plainMatch = header.match(/filename="?([^";\n]+)"?/i);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }
  return fallback;
}

export const DOCUMENT_TYPE_OPTIONS = [
  { value: 'DECLARACION_JURADA', label: 'Declaración Jurada de Origen' },
  { value: 'TICKET_PESAJE', label: 'Ticket de Pesaje' },
  { value: 'INFORME_ENSAYO', label: 'Informe de Ensayo / Laboratorio' },
  { value: 'CERTIFICADO_ORIGEN', label: 'Certificado de Origen' },
  { value: 'REGISTRO_SANITARIO', label: 'Registro Sanitario / Habilitación' },
  { value: 'OTRO', label: 'Otro Documento de Respaldo' },
] as const;

export const documentService = {
  uploadLotDocument: async (
    lotId: string | number,
    file: File,
    tipo: string,
    options?: { replace?: boolean; replacementReason?: string; expectedDocumentId?: string | number; expectedLockVersion?: number }
  ): Promise<LotDocument> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('tipo', tipo);
    if (options?.replace) {
      formData.append('replace', 'true');
    }
    if (options?.replacementReason) {
      formData.append('replacementReason', options.replacementReason.trim());
    }
    if (options?.expectedDocumentId !== undefined) {
      formData.append('expectedDocumentId', String(options.expectedDocumentId));
    }
    if (options?.expectedLockVersion !== undefined) {
      formData.append('expectedLockVersion', String(options.expectedLockVersion));
    }

    const raw = await apiRequest<any>(`/documents/lot/${lotId}/upload`, {
      method: 'POST',
      body: formData,
    });

    return {
      id: String(raw.id ?? ''),
      name: raw.name || file.name,
      type: raw.type || tipo,
      uploadedAt: raw.uploadedAt || new Date().toISOString(),
      uploadedBy: raw.uploadedBy || '',
      fileUrl: raw.fileUrl || '',
      downloadUrl: raw.downloadUrl || (raw.id ? `/api/documents/${raw.id}/download` : undefined),
      size: raw.size || 'Sin archivo',
      required: Boolean(raw.required),
      version: raw.version ?? 1,
      sha256: raw.sha256,
      active: raw.active ?? true,
      documentStatus: raw.documentStatus || 'ACTIVE',
      annulledReason: raw.annulledReason || undefined,
      annulledBy: raw.annulledBy || undefined,
      annulledRole: raw.annulledRole || undefined,
      annulledAt: raw.annulledAt || undefined,
      lockVersion: raw.lockVersion ?? 0,
      operationalDownloadAllowed: raw.operationalDownloadAllowed ?? true,
      hasPhysicalFile: Boolean(raw.hasPhysicalFile ?? true),
      availabilityStatus: raw.availabilityStatus || 'UNCHECKED',
      integrityStatus: raw.integrityStatus || (raw.sha256 ? 'UNCHECKED' : 'UNAVAILABLE'),
    };
  },

  updateLotDocumentMetadata: async (
    docId: string | number,
    payload: { name: string; reason: string; expectedLockVersion?: number }
  ): Promise<LotDocument> => {
    const raw = await apiRequest<any>(`/documents/${docId}/metadata`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: payload.name.trim(),
        reason: payload.reason.trim(),
        ...(payload.expectedLockVersion !== undefined ? { expectedLockVersion: payload.expectedLockVersion } : {}),
      }),
    });

    return {
      id: String(raw.id ?? docId),
      name: raw.name || payload.name,
      type: raw.type || 'DECLARACION_JURADA',
      uploadedAt: raw.uploadedAt || '',
      uploadedBy: raw.uploadedBy || '',
      fileUrl: raw.fileUrl || '',
      downloadUrl: raw.downloadUrl || undefined,
      size: raw.size || 'Sin archivo',
      required: Boolean(raw.required),
      version: raw.version ?? 1,
      sha256: raw.sha256,
      active: raw.active ?? true,
      documentStatus: raw.documentStatus || 'ACTIVE',
      lockVersion: raw.lockVersion ?? 0,
      operationalDownloadAllowed: raw.operationalDownloadAllowed ?? true,
      hasPhysicalFile: Boolean(raw.hasPhysicalFile),
      availabilityStatus: raw.availabilityStatus || 'UNCHECKED',
      integrityStatus: raw.integrityStatus || 'UNCHECKED',
    };
  },

  annulLotDocument: async (
    docId: string | number,
    payload: { reason: string; expectedLockVersion?: number }
  ): Promise<LotDocument> => {
    const raw = await apiRequest<any>(`/documents/${docId}/annul`, {
      method: 'POST',
      body: JSON.stringify({
        reason: payload.reason.trim(),
        ...(payload.expectedLockVersion !== undefined ? { expectedLockVersion: payload.expectedLockVersion } : {}),
      }),
    });

    return {
      id: String(raw.id ?? docId),
      name: raw.name || 'Documento.pdf',
      type: raw.type || 'DECLARACION_JURADA',
      uploadedAt: raw.uploadedAt || '',
      uploadedBy: raw.uploadedBy || '',
      fileUrl: raw.fileUrl || '',
      downloadUrl: undefined,
      size: raw.size || 'Sin archivo',
      required: Boolean(raw.required),
      version: raw.version ?? 1,
      sha256: raw.sha256,
      active: false,
      documentStatus: raw.documentStatus || 'ANNULLED',
      annulledReason: raw.annulledReason,
      annulledBy: raw.annulledBy,
      annulledRole: raw.annulledRole,
      annulledAt: raw.annulledAt,
      lockVersion: raw.lockVersion ?? 0,
      operationalDownloadAllowed: false,
      hasPhysicalFile: Boolean(raw.hasPhysicalFile),
      availabilityStatus: raw.availabilityStatus || 'UNCHECKED',
      integrityStatus: raw.integrityStatus || 'UNCHECKED',
    };
  },

  verifyLotDocument: async (docId: string | number): Promise<DocumentVerificationResult> => {
    return apiRequest<DocumentVerificationResult>(`/documents/${docId}/verify`, {
      method: 'GET',
    });
  },

  downloadLotDocument: async (
    doc: Pick<LotDocument, 'id' | 'name' | 'downloadUrl' | 'fileUrl'>
  ): Promise<{ availabilityStatus: DocumentAvailabilityStatus; integrityStatus: DocumentIntegrityStatus }> => {
    const endpoint = doc.id && /^\d+$/.test(String(doc.id))
      ? `${API_BASE_URL}/documents/${doc.id}/download`
      : doc.downloadUrl
      ? `${API_BASE_URL}${doc.downloadUrl.replace(/^\/api/, '')}`
      : `${API_BASE_URL}${doc.fileUrl.replace(/^\/api/, '')}`;

    const doFetch = async (token: string | null) =>
      fetch(endpoint, {
        method: 'GET',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

    let response: Response;
    try {
      response = await doFetch(localStorage.getItem(TOKEN_KEY));
      if (response.status === 401) {
        const refreshed = await authService.refreshToken();
        if (refreshed) {
          response = await doFetch(refreshed);
        }
      }
    } catch {
      const netErr: ApiError = new Error(
        'No se pudo establecer conexión con el servidor para descargar el documento.'
      );
      netErr.status = 0;
      netErr.errorCode = 'NETWORK_ERROR';
      netErr.isNetworkError = true;
      throw netErr;
    }

    if (!response.ok) {
      let msg = `No se pudo descargar el documento "${doc.name}" (HTTP ${response.status}).`;
      let code = `HTTP_${response.status}`;
      let reqId = response.headers.get('X-Correlation-Id') || undefined;
      try {
        const errBody = await response.json();
        if (errBody?.message) msg = errBody.message;
        if (errBody?.errorCode) code = errBody.errorCode;
        if (errBody?.correlationId) reqId = errBody.correlationId;
      } catch {
        // Non-JSON error body
      }
      const apiErr: ApiError = new Error(msg);
      apiErr.status = response.status;
      apiErr.errorCode = code;
      apiErr.technicalRequestId = reqId;
      throw apiErr;
    }

    const availabilityHeader = (response.headers.get('X-Document-Availability') || 'AVAILABLE') as DocumentAvailabilityStatus;
    const integrityHeader = (response.headers.get('X-Document-Integrity') || 'VERIFIED') as DocumentIntegrityStatus;
    const blob = await response.blob();
    const filename = extractFilenameFromContentDisposition(
      response.headers.get('Content-Disposition'),
      doc.name || 'documento.pdf'
    );
    const objectUrl = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    return {
      availabilityStatus: availabilityHeader,
      integrityStatus: integrityHeader,
    };
  },
};
