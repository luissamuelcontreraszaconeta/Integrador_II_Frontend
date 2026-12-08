export interface QaEvidenceItem {
  id: number;
  inspectionId: number;
  lotId: number;
  lotCode?: string;
  originalFileName?: string;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  fileSize: number;
  sha256?: string;
  description?: string;
  uploadedBy: string;
  uploadedAt: string;
  active?: boolean;
}

export interface QAInspectionData {
  id?: number;
  inspectorName: string;
  inspectionDate?: string;
  appearance: 'EXCELENTE' | 'BUENO' | 'REGULAR' | 'DEFECTUOSO';
  color: 'CONFORME' | 'OBSERVADO';
  texture: 'CONFORME' | 'FIRM' | 'BLANDA';
  smell: 'CARACTERISTICO' | 'OBSERVADO';
  parasiteCheck: 'AUSENCIA' | 'PRESENCIA';
  organolepticResult: 'CONFORME' | 'OBSERVADO' | 'NO_CONFORME';
  observations: string;
  evidenceUrls?: string[];
  evidences?: QaEvidenceItem[];
}

export type ColdChainIncidentCategory = 'THERMAL_DEVIATION' | 'DATA_ENTRY_ERROR';
export type ColdChainQaDisposition = 'PENDING' | 'FAVORABLE' | 'DESFAVORABLE';

export interface ColdChainIncident {
  id: string;
  lotId: string;
  lotCode: string;
  recordId?: string;
  temperatureRead: number;
  temperatureLimit: number;
  conservationType: 'CONGELADO' | 'REFRIGERADO';
  status: 'ACTIVE' | 'UNDER_REVIEW' | 'RESOLVED';
  incidentCategory?: ColdChainIncidentCategory;
  rectifiedTemperature?: number;
  verificationReadingId?: string;
  qaDisposition?: ColdChainQaDisposition;
  qaEvaluatedBy?: string;
  qaEvaluatedAt?: string;
  qaEvaluationNotes?: string;
  createdAt: string;
  reviewedAt?: string;
  resolvedAt?: string;
  reviewedBy?: string;
  resolvedBy?: string;
  technicalJustification?: string;
  actionsTaken?: string;
  evidenceUrl?: string;
  observations?: string;
}

export interface ThermalProfile {
  conservationType: 'CONGELADO' | 'REFRIGERADO';
  optimalMin: number;
  optimalMax: number;
  warningMax: number;
  criticalMax: number;
  normativeReference: string;
}

export type ColdChainComplianceState =
  | 'NO_DATA'
  | 'ACTIVE_DEVIATION'
  | 'QA_UNFAVORABLE'
  | 'PENDING_QA_EVALUATION'
  | 'STALE_DATA'
  | 'WARNING_ACTIVE'
  | 'CONFORME'
  | 'CONFORME_REMEDIATED'
  | 'CONFORME_RECTIFIED';

export interface ColdChainSummary {
  lotId: string;
  lotCode: string;
  currentComplianceState: ColdChainComplianceState;
  compliant: boolean;
  certificationEligible: boolean;
  dispatchEligible: boolean;
  fresh: boolean;
  blockingReason?: string | null;
  totalReadings: number;
  latestTemperature?: number | null;
  latestStatus?: string | null;
  latestRecordedAt?: string | null;
  latestRectified: boolean;
  hasHistoricalCriticalReading: boolean;
  historicalCriticalCount: number;
  hasActiveDeviation: boolean;
  activeIncidentCount: number;
  unlinkedCriticalCount: number;
  hasRectifiedDataEntryError: boolean;
  rectifiedDataEntryErrorCount: number;
  hasRecordedRemediationPendingQa: boolean;
  remediatedPendingQaCount: number;
  qaFavorableCount: number;
  hasQaUnfavorable: boolean;
  qaUnfavorableCount: number;
  thermalProfile?: ThermalProfile;
}
