import { QAInspectionData, QaEvidenceItem } from '../types/quality';
import { API_BASE_URL } from './apiConfig';
import { apiRequest, ApiError } from './apiClient';
import { authService } from '../auth/auth.service';

const QUALITY_API = `${API_BASE_URL}/quality`;

const getAuthHeaders = () => {
  const token = localStorage.getItem('exportrace_jwt_token');
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const qualityService = {
  getInspectionByLotId: async (lotId: number | string): Promise<QAInspectionData | null> => {
    try {
      return await apiRequest<QAInspectionData>(`/quality/lot/${lotId}`);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 404) return null;
      throw err;
    }
  },

  saveInspection: async (lotId: number | string, data: QAInspectionData): Promise<QAInspectionData> => {
    return apiRequest<QAInspectionData>(`/quality/lot/${lotId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  uploadEvidence: async (
    inspectionId: number | string,
    file: File,
    description?: string
  ): Promise<QaEvidenceItem> => {
    const formData = new FormData();
    formData.append('file', file);
    if (description) {
      formData.append('description', description);
    }
    return apiRequest<QaEvidenceItem>(`/quality/inspections/${inspectionId}/evidence`, {
      method: 'POST',
      body: formData,
    });
  },

  getEvidencesByInspection: async (inspectionId: number | string): Promise<QaEvidenceItem[]> => {
    try {
      return await apiRequest<QaEvidenceItem[]>(`/quality/inspections/${inspectionId}/evidence`);
    } catch {
      return [];
    }
  },

  getEvidencesByLot: async (lotId: number | string): Promise<QaEvidenceItem[]> => {
    try {
      return await apiRequest<QaEvidenceItem[]>(`/quality/lots/${lotId}/evidence`);
    } catch {
      return [];
    }
  },

  deleteEvidence: async (
    inspectionId: number | string,
    evidenceId: number | string
  ): Promise<void> => {
    await apiRequest(`/quality/inspections/${inspectionId}/evidence/${evidenceId}`, {
      method: 'DELETE',
    });
  },

  /**
   * Fetches protected image binary using JWT (with automatic 401 refresh) and returns temporary Object URL.
   * Caller must call URL.revokeObjectURL on unmount.
   */
  fetchEvidenceBlobUrl: async (evidenceId: number | string): Promise<string> => {
    const doFetch = (headers: Record<string, string>) =>
      fetch(`${QUALITY_API}/evidence/${evidenceId}`, {
        credentials: 'include',
        headers,
      });

    let res = await doFetch(getAuthHeaders());
    if (res.status === 401) {
      const refreshed = await authService.refreshToken();
      if (refreshed) {
        res = await doFetch({ Authorization: `Bearer ${refreshed}` });
      }
    }
    if (!res.ok) {
      let msg = `No se pudo cargar la imagen protegida (HTTP ${res.status}).`;
      try {
        const errBody = await res.json();
        if (errBody?.message) msg = errBody.message;
      } catch {
        // non-JSON
      }
      const apiErr: ApiError = new Error(msg);
      apiErr.status = res.status;
      apiErr.errorCode = res.status === 404 ? 'FILE_NOT_FOUND' : `HTTP_${res.status}`;
      throw apiErr;
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};

export const coldChainApiService = {
  getLogsByLotId: async (lotId: number | string): Promise<any[]> => {
    try {
      return await apiRequest<any[]>(`/cold-chain/lot/${lotId}`);
    } catch {
      return [];
    }
  },

  getThermalProfile: async (lotId: number | string): Promise<any | null> => {
    try {
      return await apiRequest<any>(`/cold-chain/lot/${lotId}/profile`);
    } catch {
      return null;
    }
  },

  getIncidentsByLotId: async (lotId: number | string): Promise<any[]> => {
    try {
      return await apiRequest<any[]>(`/cold-chain/lot/${lotId}/incidents`);
    } catch {
      return [];
    }
  },

  getSummaryByLotId: async (lotId: number | string): Promise<any | null> => {
    try {
      return await apiRequest<any>(`/cold-chain/lot/${lotId}/summary`);
    } catch {
      return null;
    }
  },

  addTemperatureLog: async (
    lotId: number | string,
    data: { temperature: number; location?: string; responsible?: string; observations?: string }
  ): Promise<any> => {
    return apiRequest<any>(`/cold-chain/lot/${lotId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  reviewIncident: async (incidentId: number | string, notes?: string): Promise<any> => {
    return apiRequest<any>(`/cold-chain/incidents/${incidentId}/review`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  resolveIncident: async (
    incidentId: number | string,
    data: {
      technicalJustification: string;
      actionsTaken?: string;
      observations?: string;
      incidentCategory?: 'THERMAL_DEVIATION' | 'DATA_ENTRY_ERROR';
      rectifiedTemperature?: number;
    }
  ): Promise<any> => {
    return apiRequest<any>(`/cold-chain/incidents/${incidentId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  evaluateIncidentByQa: async (
    incidentId: number | string,
    data: {
      disposition: 'FAVORABLE' | 'DESFAVORABLE';
      evaluationNotes: string;
      rejectLot?: boolean;
    }
  ): Promise<any> => {
    return apiRequest<any>(`/cold-chain/incidents/${incidentId}/qa-evaluate`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
