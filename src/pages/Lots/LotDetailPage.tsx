import React, { useState, useRef } from 'react';
import { useLots } from '../../context/LotContext';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/layout/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { LotTimeline } from '../../components/lots/LotTimeline';
import { ValidationChecklist } from '../../components/lots/ValidationChecklist';
import { ColdChainGraph } from '../../components/lots/ColdChainGraph';
import { QRCodeModal } from '../../components/lots/QRCodeModal';
import { ExpedienteDigitalView } from '../../components/lots/ExpedienteDigitalView';
import { QaEvidenceGallery } from '../../components/lots/QaEvidenceGallery';
import { EditLotModal } from '../../components/lots/EditLotModal';
import { CancelLotModal } from '../../components/lots/CancelLotModal';
import { AnnulDocumentModal } from '../../components/lots/AnnulDocumentModal';
import { ReplaceDocumentModal } from '../../components/lots/ReplaceDocumentModal';
import { EditDocumentMetadataModal } from '../../components/lots/EditDocumentMetadataModal';
import { IncidentErrorPanel } from '../../components/support/IncidentErrorPanel';
import { ApiError } from '../../services/apiClient';
import { documentService, DOCUMENT_TYPE_OPTIONS } from '../../services/documentService';
import { formatWeightQuantity, parseTemperatureInput, sanitizeDecimalInput } from '../../utils/numericInput';
import {
  evaluateRequiredCertificationDocuments,
  getDocumentLifecycleStatus,
  resolveDocumentStatus,
} from '../../utils/documentStatus';
import {
  DocumentAvailabilityStatus,
  DocumentIntegrityStatus,
  LotDocument,
} from '../../types/lot';
import { SanitaryCertificate } from '../../types/certification';
import {
  QrCode,
  ShieldCheck,
  FileText,
  Thermometer,
  Award,
  CheckCircle2,
  AlertTriangle,
  History,
  Download,
  Plus,
  Send,
  Upload,
  Edit3,
  Ban,
  FileCheck,
} from 'lucide-react';

interface LotDetailPageProps {
  lotId: string;
  onNavigate: (path: string) => void;
}

export const LotDetailPage: React.FC<LotDetailPageProps> = ({ lotId, onNavigate }) => {
  const {
    getLotById,
    runValidation,
    addColdChainLog,
    getCertificate,
    initiateCertification,
    updateLot,
    cancelLot,
    refreshData,
  } = useLots();
  const { currentRole, currentUser } = useAuth();

  React.useEffect(() => {
    refreshData();
  }, [lotId, refreshData]);

  const lot = getLotById(lotId);
  const [activeTab, setActiveTab] = useState<
    'RESUMEN' | 'PRODUCCION' | 'CALIDAD' | 'COLD_CHAIN' | 'DOCUMENTOS' | 'CERTIFICACION' | 'HISTORIAL'
  >('RESUMEN');

  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [certificate, setCertificate] = useState<SanitaryCertificate | null>(null);
  const [opError, setOpError] = useState<{
    message: string;
    action: string;
    status?: number;
    code?: string;
    reqId?: string;
  } | null>(null);
  const [opSuccess, setOpSuccess] = useState<string | null>(null);

  // Temperature entry form state (BR-UAT-06: string state avoids 0 insertion on clear)
  const [tempInput, setTempInput] = useState<string>('');
  const [tempError, setTempError] = useState<string | null>(null);
  const [tempLoc, setTempLoc] = useState('Cámara N° 01 - Paita');
  const [isSavingTemp, setIsSavingTemp] = useState(false);

  // Document upload, download & on-demand verification state (BR-UAT-04 / OBS-RC3-01)
  const [docType, setDocType] = useState<string>('DECLARACION_JURADA');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [verifyingDocId, setVerifyingDocId] = useState<string | null>(null);
  const [annulTargetDoc, setAnnulTargetDoc] = useState<LotDocument | null>(null);
  const [isAnnullingDoc, setIsAnnullingDoc] = useState(false);
  const [annulError, setAnnulError] = useState<string | null>(null);
  const [replaceTargetDoc, setReplaceTargetDoc] = useState<LotDocument | null>(null);
  const [isReplacingDoc, setIsReplacingDoc] = useState(false);
  const [replaceError, setReplaceError] = useState<string | null>(null);
  const [editMetaTargetDoc, setEditMetaTargetDoc] = useState<LotDocument | null>(null);
  const [isEditingMetaDoc, setIsEditingMetaDoc] = useState(false);
  const [editMetaError, setEditMetaError] = useState<string | null>(null);
  const [showHistoricalDocs, setShowHistoricalDocs] = useState(true);
  const [docStatusOverrides, setDocStatusOverrides] = useState<
    Record<
      string,
      {
        availabilityStatus?: DocumentAvailabilityStatus;
        integrityStatus?: DocumentIntegrityStatus;
        detailMessage?: string;
      }
    >
  >({});
  const docFileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (lot?.certificationId) {
      getCertificate(lot.certificationId).then((cert) => setCertificate(cert));
    }
  }, [lot, getCertificate]);

  if (!lot) {
    return (
      <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200 shadow-sm">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold text-slate-800">Lote no encontrado</h3>
        <p className="text-xs text-slate-500 mt-1">El lote especificado ({lotId}) no existe o fue eliminado.</p>
        <Button variant="teal" size="sm" onClick={() => onNavigate('/lots')} className="mt-4">
          Volver a la lista de lotes
        </Button>
      </div>
    );
  }

  const isImmutableForEdit =
    lot.status === 'CERTIFIED' ||
    lot.status === 'READY_FOR_DISPATCH' ||
    lot.status === 'DISPATCHED' ||
    lot.status === 'CANCELLED' ||
    lot.status === 'REJECTED';

  const isImmutableForCancel =
    lot.status === 'REJECTED' ||
    lot.status === 'IN_CERTIFICATION' ||
    lot.status === 'CERTIFIED' ||
    lot.status === 'READY_FOR_DISPATCH' ||
    lot.status === 'DISPATCHED' ||
    lot.status === 'CANCELLED';

  const canEditLot =
    !isImmutableForEdit &&
    (currentRole === 'PRODUCCION' || currentRole === 'ADMINISTRADOR' || currentRole === 'SUPERADMIN');

  const canCancelLot =
    !isImmutableForCancel &&
    ((currentRole === 'PRODUCCION' && (lot.status === 'REGISTERED' || lot.status === 'PENDING_QA')) ||
      currentRole === 'ADMINISTRADOR' ||
      currentRole === 'SUPERADMIN');

  // Permiso granular RBAC DOCUMENT_ANNUL (el backend es siempre la autoridad definitiva)
  const hasDocumentAnnulPermission = Boolean(currentUser?.permissions?.includes('DOCUMENT_ANNUL'));
  const isPostValidationLot =
    lot.status === 'READY_FOR_CERTIFICATION' || lot.status === 'IN_CERTIFICATION';

  const allowedDocTypeValues: string[] = (() => {
    if (currentRole === 'SUPERADMIN' || currentRole === 'ADMINISTRADOR') {
      return DOCUMENT_TYPE_OPTIONS.map((o) => o.value);
    }
    if (currentRole === 'PRODUCCION') {
      return ['DECLARACION_JURADA', 'TICKET_PESAJE', 'OTRO'];
    }
    if (currentRole === 'LOGISTICA') {
      return ['CERTIFICADO_ORIGEN', 'REGISTRO_SANITARIO', 'OTRO'];
    }
    if (currentRole === 'QA') {
      return hasDocumentAnnulPermission
        ? DOCUMENT_TYPE_OPTIONS.map((o) => o.value)
        : ['INFORME_ENSAYO', 'REGISTRO_SANITARIO', 'OTRO'];
    }
    return [];
  })();

  const allowedDocTypeOptions = DOCUMENT_TYPE_OPTIONS.filter((o) =>
    allowedDocTypeValues.includes(o.value)
  );

  const effectiveUploadDocType = allowedDocTypeValues.includes(docType)
    ? docType
    : allowedDocTypeValues[0] || 'OTRO';

  const canUploadDocs =
    !isImmutableForEdit &&
    allowedDocTypeValues.length > 0 &&
    !(isPostValidationLot && (currentRole === 'PRODUCCION' || (currentRole === 'QA' && !hasDocumentAnnulPermission)));

  const canMutateDocType = (rawType?: string) => {
    if (!canUploadDocs) return false;
    const normalized = (rawType || 'OTRO').toUpperCase();
    return allowedDocTypeValues.includes(normalized);
  };

  const canAnnulDocs = !isImmutableForEdit && hasDocumentAnnulPermission;

  const activeDocs = lot.documents.filter(
    (d) => d.active !== false && getDocumentLifecycleStatus(d) === 'ACTIVE'
  );
  const historicalDocs = lot.documents.filter(
    (d) => d.active === false || getDocumentLifecycleStatus(d) !== 'ACTIVE'
  );
  const docP0Evaluation = evaluateRequiredCertificationDocuments(lot.documents);

  const handleRunValidation = async () => {
    setIsValidating(true);
    setOpError(null);
    try {
      await runValidation(lot.id);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setOpError({
        message: apiErr?.message || 'Error al ejecutar la validación integral del lote.',
        action: `Ejecutar validación integral del lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setIsValidating(false);
    }
  };

  const handleAddTempLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpError(null);
    setTempError(null);
    setOpSuccess(null);

    const parsed = parseTemperatureInput(tempInput);
    if (!parsed.valid || parsed.value === undefined) {
      setTempError(parsed.error || 'Ingrese una temperatura válida.');
      return;
    }

    setIsSavingTemp(true);
    try {
      await addColdChainLog(lot.id, parsed.value, tempLoc);
      setTempInput('');
      setOpSuccess(`Lectura térmica de ${parsed.value}°C registrada correctamente.`);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setOpError({
        message: apiErr?.message || 'Error al registrar lectura de temperatura en el lote.',
        action: `Registrar lectura térmica (${parsed.value}°C) en lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setIsSavingTemp(false);
    }
  };

  const handleUploadDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOpError(null);
    setOpSuccess(null);

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setOpError({
        message: 'Solo se admiten archivos con formato PDF (.pdf).',
        action: `Subir documento PDF al lote ${lot.code}`,
        status: 400,
      });
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setOpError({
        message: 'El documento supera el límite máximo permitido de 15 MB.',
        action: `Subir documento PDF al lote ${lot.code}`,
        status: 400,
      });
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      return;
    }

    setIsUploadingDoc(true);
    try {
      const uploaded = await documentService.uploadLotDocument(lot.id, file, effectiveUploadDocType);
      await refreshData();
      setOpSuccess(`Documento "${uploaded.name}" (v${uploaded.version || 1}) cargado correctamente.`);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setOpError({
        message: apiErr?.message || 'No se pudo cargar el documento PDF.',
        action: `Subir documento ${effectiveUploadDocType} al lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setIsUploadingDoc(false);
      if (docFileInputRef.current) docFileInputRef.current.value = '';
    }
  };

  const handleVerifyDoc = async (doc: LotDocument) => {
    setOpError(null);
    setOpSuccess(null);
    setVerifyingDocId(doc.id);
    try {
      const res = await documentService.verifyLotDocument(doc.id);
      setDocStatusOverrides((prev) => ({
        ...prev,
        [doc.id]: {
          availabilityStatus: res.availabilityStatus,
          integrityStatus: res.integrityStatus,
          detailMessage: res.message,
        },
      }));
      if (res.availabilityStatus === 'AVAILABLE' && res.integrityStatus === 'VERIFIED') {
        setOpSuccess(`Documento "${doc.name}": disponible e integridad SHA-256 verificada.`);
      } else {
        setOpError({
          message: res.message,
          action: `Verificar disponibilidad e integridad de ${doc.name} (lote ${lot.code})`,
          status:
            res.availabilityStatus === 'STORAGE_UNAVAILABLE'
              ? 503
              : res.integrityStatus === 'COMPROMISED'
              ? 409
              : 404,
        });
      }
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 503 || apiErr?.isNetworkError) {
        setDocStatusOverrides((prev) => ({
          ...prev,
          [doc.id]: {
            availabilityStatus: 'STORAGE_UNAVAILABLE',
            integrityStatus: 'STORAGE_UNAVAILABLE',
            detailMessage: 'Almacenamiento temporalmente inaccesible.',
          },
        }));
      }
      setOpError({
        message: apiErr?.message || `No se pudo verificar el documento "${doc.name}".`,
        action: `Verificar documento ${doc.name} del lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setVerifyingDocId(null);
    }
  };

  const handleRegularizeDoc = (doc: LotDocument) => {
    setDocType(doc.type || 'DECLARACION_JURADA');
    setOpError(null);
    setOpSuccess(
      `Seleccione el archivo PDF real para cargar una nueva versión válida de "${doc.name}" (${doc.type}). El historial anterior se conservará intacto.`
    );
    setTimeout(() => docFileInputRef.current?.click(), 50);
  };

  const handleOpenAnnulModal = (doc: LotDocument) => {
    setAnnulError(null);
    setOpError(null);
    setAnnulTargetDoc(doc);
  };

  const handleOpenReplaceModal = (doc: LotDocument) => {
    setReplaceError(null);
    setOpError(null);
    setReplaceTargetDoc(doc);
  };

  const handleConfirmReplaceDoc = async (file: File, reason: string) => {
    if (!replaceTargetDoc) return;
    setIsReplacingDoc(true);
    setReplaceError(null);
    setOpError(null);
    try {
      const created = await documentService.uploadLotDocument(lot.id, file, replaceTargetDoc.type, {
        replace: true,
        replacementReason: reason,
        expectedDocumentId: replaceTargetDoc.id,
        expectedLockVersion: replaceTargetDoc.lockVersion,
      });
      setReplaceTargetDoc(null);
      setShowHistoricalDocs(true);
      await refreshData();
      setOpSuccess(
        `Archivo reemplazado correctamente: nueva versión v${created.version ?? 2} ("${created.name}") activa. La versión anterior se conservó en el historial.`
      );
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 409) {
        await refreshData();
      }
      const msg = apiErr?.message || 'No se pudo reemplazar el archivo PDF. El documento vigente se mantuvo intacto.';
      setReplaceError(msg);
      setOpError({
        message: msg,
        action: `Reemplazar archivo ${replaceTargetDoc.name} (${replaceTargetDoc.type}) en lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setIsReplacingDoc(false);
    }
  };

  const handleOpenEditMetaModal = (doc: LotDocument) => {
    setEditMetaError(null);
    setOpError(null);
    setEditMetaTargetDoc(doc);
  };

  const handleConfirmEditMeta = async (name: string, reason: string) => {
    if (!editMetaTargetDoc) return;
    setIsEditingMetaDoc(true);
    setEditMetaError(null);
    setOpError(null);
    try {
      const updated = await documentService.updateLotDocumentMetadata(editMetaTargetDoc.id, {
        name,
        reason,
        expectedLockVersion: editMetaTargetDoc.lockVersion,
      });
      setEditMetaTargetDoc(null);
      await refreshData();
      setOpSuccess(
        `Metadato permitido actualizado: "${updated.name}" (v${updated.version ?? 1}, SHA-256 intacto).`
      );
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 409) {
        await refreshData();
      }
      const msg = apiErr?.message || 'No se pudo actualizar el nombre del documento.';
      setEditMetaError(msg);
      setOpError({
        message: msg,
        action: `Editar metadato permitido del documento ${editMetaTargetDoc.name} en lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setIsEditingMetaDoc(false);
    }
  };

  const handleConfirmAnnulDoc = async (reason: string) => {
    if (!annulTargetDoc) return;
    setIsAnnullingDoc(true);
    setAnnulError(null);
    setOpError(null);
    try {
      await documentService.annulLotDocument(annulTargetDoc.id, {
        reason,
        expectedLockVersion: annulTargetDoc.lockVersion,
      });
      const targetName = annulTargetDoc.name;
      const targetType = annulTargetDoc.type;
      setAnnulTargetDoc(null);
      setShowHistoricalDocs(true);
      await refreshData();
      setOpSuccess(
        `Documento "${targetName}" (${targetType}) anulado lógicamente con auditoría. Los requisitos P0 del lote han sido reevaluados.`
      );
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 409) {
        await refreshData();
      }
      const message =
        apiErr?.status === 403
          ? 'Permiso denegado (HTTP 403): su cuenta no posee el permiso DOCUMENT_ANNUL.'
          : apiErr?.status === 409
          ? apiErr?.message ||
            'Conflicto de concurrencia o expediente bloqueado (HTTP 409). Se actualizó el estado del lote.'
          : apiErr?.message || 'No se pudo anular el documento.';
      setAnnulError(message);
      setOpError({
        message,
        action: `Anular lógicamente documento ${annulTargetDoc.name} (${annulTargetDoc.type}) en lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setIsAnnullingDoc(false);
    }
  };

  const handleDownloadDoc = async (doc: LotDocument) => {
    setOpError(null);
    setDownloadingDocId(doc.id);
    try {
      const result = await documentService.downloadLotDocument(doc);
      setDocStatusOverrides((prev) => ({
        ...prev,
        [doc.id]: {
          availabilityStatus: result.availabilityStatus,
          integrityStatus: result.integrityStatus,
        },
      }));
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 404) {
        setDocStatusOverrides((prev) => ({
          ...prev,
          [doc.id]: {
            availabilityStatus: 'UNAVAILABLE',
            integrityStatus: 'UNAVAILABLE',
            detailMessage: 'Archivo físico no encontrado en almacenamiento persistente.',
          },
        }));
      } else if (apiErr?.status === 409) {
        setDocStatusOverrides((prev) => ({
          ...prev,
          [doc.id]: {
            availabilityStatus: 'AVAILABLE',
            integrityStatus: 'COMPROMISED',
            detailMessage: 'El archivo descargado no coincide con el hash SHA-256 registrado.',
          },
        }));
      } else if (apiErr?.status === 503 || apiErr?.isNetworkError) {
        setDocStatusOverrides((prev) => ({
          ...prev,
          [doc.id]: {
            availabilityStatus: 'STORAGE_UNAVAILABLE',
            integrityStatus: 'STORAGE_UNAVAILABLE',
            detailMessage: 'Almacenamiento temporalmente inaccesible.',
          },
        }));
      }
      setOpError({
        message: apiErr?.message || `No se pudo descargar el documento "${doc.name}".`,
        action: `Descargar documento ${doc.name} del lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleStartCert = async () => {
    setOpError(null);
    try {
      const cert = await initiateCertification(lot.id);
      setCertificate(cert);
      onNavigate(`/certification`);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      setOpError({
        message: apiErr?.message || 'Error al iniciar trámite de certificación SANIPES.',
        action: `Iniciar trámite de certificación SANIPES para lote ${lot.code}`,
        status: apiErr?.status,
        code: apiErr?.errorCode,
        reqId: apiErr?.technicalRequestId,
      });
    }
  };

  const tabs = [
    { id: 'RESUMEN', label: 'Resumen & Validación', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'PRODUCCION', label: 'Producción', icon: <FileText className="w-4 h-4" /> },
    { id: 'CALIDAD', label: 'Control QA', icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'COLD_CHAIN', label: 'Cadena de Frío', icon: <Thermometer className="w-4 h-4" /> },
    { id: 'DOCUMENTOS', label: 'Documentos', icon: <FileText className="w-4 h-4" /> },
    { id: 'CERTIFICACION', label: 'Certificación SANIPES', icon: <Award className="w-4 h-4" /> },
    { id: 'HISTORIAL', label: 'Historial Audit', icon: <History className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header Command Bar */}
      <PageHeader
        title={`Lote Digital: ${lot.code}`}
        subtitle={`${lot.production.productName} (${formatWeightQuantity(lot.production.quantity)} ${lot.production.unit})`}
        breadcrumbs={[
          { label: 'Inicio', onClick: () => onNavigate('/dashboard') },
          { label: 'Lotes', onClick: () => onNavigate('/lots') },
          { label: lot.code },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={lot.status} size="lg" />
            {canEditLot && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditModalOpen(true)}
                icon={<Edit3 className="w-4 h-4 text-[#0F6CBD]" />}
              >
                Editar Lote
              </Button>
            )}
            {canCancelLot && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setCancelModalOpen(true)}
                icon={<Ban className="w-4 h-4" />}
              >
                Anular Lote
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setQrModalOpen(true)}
              icon={<QrCode className="w-4 h-4 text-[#0F6CBD]" />}
            >
              Código QR
            </Button>
          </div>
        }
      />

      {lot.status === 'CANCELLED' && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-3">
          <Ban className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <p className="font-bold">Lote Anulado (CANCELLED)</p>
            <p className="text-rose-800 mt-0.5">
              Este lote se encuentra anulado lógicamente. Se conserva únicamente para auditoría y trazabilidad histórica; no admite edición, carga documental ni despacho.
            </p>
          </div>
        </div>
      )}

      {/* 6-step interactive Timeline */}
      <LotTimeline timeline={lot.timeline} />

      {opSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{opSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setOpSuccess(null)}
            className="text-emerald-700 hover:underline text-[11px] font-semibold"
          >
            Cerrar
          </button>
        </div>
      )}

      {opError && (
        <IncidentErrorPanel
          title={`Incidencia operativa en lote ${lot.code}`}
          message={opError.message}
          httpStatus={opError.status}
          errorCode={opError.code}
          technicalRequestId={opError.reqId}
          module="LOTES"
          route={`/lots/${lot.id}`}
          category="LOTS"
          lotId={Number(lot.id) || undefined}
          lotCode={lot.code}
          actionAttempted={opError.action}
          onDismiss={() => setOpError(null)}
          onNavigate={onNavigate}
        />
      )}

      {/* Tabs navigation */}
      <div className="border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-[#0F6CBD] text-[#0F6CBD] bg-blue-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB CONTENT: 1. RESUMEN */}
      {activeTab === 'RESUMEN' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-3">
              Estado Integral por Áreas de Responsabilidad
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-center">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Producción</span>
                <span className="text-xs font-bold text-emerald-600 mt-1 block">COMPLETO</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Calidad QA</span>
                <span
                  className={`text-xs font-bold mt-1 block ${
                    lot.qa?.organolepticResult === 'CONFORME'
                      ? 'text-emerald-600'
                      : lot.qa
                      ? 'text-rose-600'
                      : 'text-amber-600'
                  }`}
                >
                  {lot.qa ? lot.qa.organolepticResult : 'PENDIENTE'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Cadena Frío</span>
                <span
                  className={`text-xs font-bold mt-1 block ${
                    lot.coldChainLogs.length > 0 ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {lot.coldChainLogs.length > 0 ? `${lot.coldChainLogs.length} LECTURAS` : 'PENDIENTE'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Documentación</span>
                <span
                  className={`text-xs font-bold mt-1 block ${
                    activeDocs.length >= 2
                      ? 'text-emerald-600'
                      : activeDocs.length > 0
                      ? 'text-amber-600'
                      : 'text-amber-600'
                  }`}
                >
                  {activeDocs.length >= 2
                    ? `COMPLETA (${activeDocs.length})`
                    : activeDocs.length > 0
                    ? `PARCIAL (${activeDocs.length}/2)`
                    : 'PENDIENTE (0)'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Validación</span>
                <span
                  className={`text-xs font-bold mt-1 block ${
                    lot.validation?.isValidated ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {lot.validation?.isValidated ? 'APROBADO' : 'PENDIENTE'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Certificación</span>
                <span className="text-xs font-bold text-[#0F6CBD] mt-1 block">
                  {certificate ? certificate.status : 'NO INICIADA'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-500 uppercase block font-semibold">Despacho</span>
                <span
                  className={`text-xs font-bold mt-1 block ${
                    lot.status === 'READY_FOR_DISPATCH' || lot.status === 'DISPATCHED'
                      ? 'text-emerald-600'
                      : 'text-slate-400'
                  }`}
                >
                  {lot.status === 'DISPATCHED'
                    ? 'DESPACHADO'
                    : lot.status === 'READY_FOR_DISPATCH'
                    ? 'APTO'
                    : 'BLOQUEADO'}
                </span>
              </div>
            </div>
          </div>

          <ValidationChecklist
            lot={lot}
            onRunValidation={handleRunValidation}
            onSendToLogistics={() => onNavigate('/logistics')}
            onNotifyResponsible={() =>
              setOpSuccess(`Notificación operativa registrada para el área responsable del lote ${lot.code}.`)
            }
            isSubmitting={isValidating}
          />
        </div>
      )}

      {/* TAB CONTENT: 2. PRODUCCION */}
      {activeTab === 'PRODUCCION' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
              Ficha Técnica de Origen y Producción
            </h3>
            {canEditLot && (
              <Button variant="outline" size="sm" onClick={() => setEditModalOpen(true)} icon={<Edit3 className="w-3.5 h-3.5" />}>
                Editar datos
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Producto</span>
              <span className="font-semibold text-slate-900">{lot.production.productName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Especie Científica</span>
              <span className="font-semibold text-[#0F9D8A] italic">{lot.production.scientificName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Volumen / Medida</span>
              <span className="font-semibold text-slate-900 font-mono">
                {formatWeightQuantity(lot.production.quantity)} {lot.production.unit}
              </span>
              {lot.production.unit === 'TN' && lot.production.netWeightKg !== undefined && (
                <span className="block text-[11px] text-slate-500 font-mono">
                  ({lot.production.netWeightKg.toLocaleString('en-US', { maximumFractionDigits: 3 })} kg)
                </span>
              )}
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Proveedor Pesquero</span>
              <span className="font-semibold text-slate-800">{lot.production.supplier}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Embarcación</span>
              <span className="font-semibold text-slate-800">{lot.production.vesselName}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Planta / Puerto de Recepción</span>
              <span className="font-semibold text-slate-800">{lot.production.portOfOrigin}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Línea de Producción</span>
              <span className="font-semibold text-slate-800">{lot.production.productionLine}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Supervisor / Responsable</span>
              <span className="font-semibold text-slate-800">{lot.production.shiftSupervisor}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold block">Versión de Control</span>
              <span className="font-mono text-xs text-slate-600">v{lot.version ?? 0}</span>
            </div>
          </div>
          {lot.production.notes && (
            <div className="pt-3 border-t border-slate-100 text-xs text-slate-700">
              <span className="font-semibold uppercase text-slate-500 block mb-1">Observaciones</span>
              <p>{lot.production.notes}</p>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: 3. CALIDAD QA */}
      {activeTab === 'CALIDAD' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
              Inspección Organoléptica QA
            </h3>
            {!isImmutableForEdit && (currentRole === 'SUPERADMIN' || currentRole === 'QA' || currentRole === 'ADMINISTRADOR') && (
              <Button
                variant="teal"
                size="sm"
                onClick={() => onNavigate(`/quality/inspect/${lot.id}`)}
                icon={<Plus className="w-4 h-4" />}
              >
                + Registrar Inspección QA
              </Button>
            )}
          </div>

          {lot.qa ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block font-semibold">Apariencia</span>
                  <span className="text-slate-900 font-bold text-sm mt-0.5 block">{lot.qa.appearance}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block font-semibold">Coloración</span>
                  <span className="text-slate-900 font-bold text-sm mt-0.5 block">{lot.qa.color}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block font-semibold">Textura Muscular</span>
                  <span className="text-slate-900 font-bold text-sm mt-0.5 block">{lot.qa.texture}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-slate-500 block font-semibold">Ausencia de Parásitos</span>
                  <span className="text-emerald-600 font-bold text-sm mt-0.5 block">{lot.qa.parasiteCheck}</span>
                </div>
              </div>

              {/* BR-UAT-05: Real authenticated photographic evidence gallery (never unauthenticated <img> or Unsplash fallback) */}
              <QaEvidenceGallery lotId={lot.id} />
            </div>
          ) : (
            <p className="text-xs text-amber-600 italic">Inspección organoléptica aún no realizada.</p>
          )}
        </div>
      )}

      {/* TAB CONTENT: 4. CADENA DE FRIO */}
      {activeTab === 'COLD_CHAIN' && (
        <div className="space-y-6">
          <ColdChainGraph
            logs={lot.coldChainLogs}
            summary={lot.coldChainSummary}
            thermalProfile={lot.thermalProfile}
          />

          {/* Manual Temperature Entry Form (BR-UAT-06) */}
          {!isImmutableForEdit && (currentRole === 'SUPERADMIN' || currentRole === 'QA' || currentRole === 'ADMINISTRADOR') && (
            <form onSubmit={handleAddTempLog} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F6CBD]">
                + Registro Manual de Temperatura (°C)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="lot-temp-input" className="block text-xs font-semibold text-slate-700 mb-1">
                    Temperatura °C (Target ≤ -18°C)
                  </label>
                  <input
                    id="lot-temp-input"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ej. -20.5"
                    className={`w-full bg-white border rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 ${
                      tempError
                        ? 'border-rose-400 focus:ring-rose-400/20 focus:border-rose-500'
                        : 'border-slate-300 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]'
                    }`}
                    value={tempInput}
                    onChange={(e) => {
                      setTempInput(sanitizeDecimalInput(e.target.value, true));
                      if (tempError) setTempError(null);
                    }}
                  />
                  {tempError && <p className="text-[11px] text-rose-600 mt-1 font-medium">{tempError}</p>}
                </div>
                <div>
                  <label htmlFor="lot-temp-loc" className="block text-xs font-semibold text-slate-700 mb-1">
                    Ubicación / Cámara
                  </label>
                  <input
                    id="lot-temp-loc"
                    type="text"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
                    value={tempLoc}
                    onChange={(e) => setTempLoc(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    variant="teal"
                    size="md"
                    type="submit"
                    isLoading={isSavingTemp}
                    icon={<Send className="w-4 h-4" />}
                  >
                    Guardar Lectura
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB CONTENT: 5. DOCUMENTOS (BR-UAT-03 & BR-UAT-04) */}
      {activeTab === 'DOCUMENTOS' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                Expediente Documental del Lote
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Documentos PDF con validación de cabecera mágica (%PDF-), versionamiento inmutable y hash SHA-256.
              </p>
            </div>

            {canUploadDocs && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Tipo de documento PDF"
                  value={effectiveUploadDocType}
                  onChange={(e) => setDocType(e.target.value)}
                  disabled={isUploadingDoc}
                  className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
                >
                  {allowedDocTypeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  ref={docFileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={handleUploadDocFile}
                />
                <Button
                  variant="teal"
                  size="sm"
                  type="button"
                  isLoading={isUploadingDoc}
                  onClick={() => docFileInputRef.current?.click()}
                  icon={<Upload className="w-3.5 h-3.5" />}
                >
                  Subir PDF
                </Button>
              </div>
            )}
          </div>

          {/* Banner de estado P0 documental en tiempo real */}
          <div
            className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              docP0Evaluation.compliant
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : docP0Evaluation.storageTemporarilyUnavailable
                ? 'bg-orange-50/70 border-orange-200 text-orange-900'
                : 'bg-amber-50/70 border-amber-200 text-amber-900'
            }`}
          >
            <div>
              <span className="font-bold">
                {docP0Evaluation.compliant
                  ? 'Requisitos P0 documentales completos'
                  : 'Requisitos P0 documentales pendientes'}
              </span>
              <span className="block text-[11px] mt-0.5">{docP0Evaluation.summary}</span>
            </div>
            <span className="font-mono text-[11px] font-semibold">
              Vigentes: {activeDocs.length} · Historial: {historicalDocs.length}
            </span>
          </div>

          {lot.documents.length === 0 ? (
            <div className="py-10 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Aún no se han cargado documentos PDF para este lote
              </p>
              <p className="text-xs text-slate-500">
                Adjunte la Declaración Jurada de Origen y el Ticket de Pesaje para completar el expediente digital.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Sección 1: Documentos Vigentes (ACTIVE) */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Documentos Vigentes ({activeDocs.length})
                </h4>
                {activeDocs.length === 0 ? (
                  <div className="p-4 text-xs text-amber-800 bg-amber-50/60 border border-amber-200 rounded-lg">
                    No existen documentos vigentes activos en este expediente. Cargue una nueva versión PDF para cumplir los requisitos P0.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg px-4">
                    {activeDocs.map((doc) => {
                      const override = docStatusOverrides[doc.id];
                      const resolved = resolveDocumentStatus(doc, override);
                      const toneClasses: Record<string, string> = {
                        emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                        amber: 'bg-amber-50 text-amber-800 border-amber-200',
                        rose: 'bg-rose-50 text-rose-700 border-rose-200',
                        orange: 'bg-orange-50 text-orange-800 border-orange-200',
                        slate: 'bg-slate-50 text-slate-600 border-slate-200',
                      };
                      return (
                        <div key={doc.id} className="py-4 flex flex-col gap-3 text-xs">
                          <div className="flex items-start gap-3 min-w-0">
                            <FileText className="w-5 h-5 text-[#0F6CBD] shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-semibold text-slate-900 break-all">{doc.name}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-semibold">
                                  {doc.type} • v{doc.version ?? 1}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${toneClasses[resolved.lifecycleBadge.tone]}`}
                                  title={resolved.lifecycleBadge.title}
                                >
                                  {resolved.lifecycleBadge.label}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${toneClasses[resolved.availabilityBadge.tone]}`}
                                  title={resolved.availabilityBadge.title}
                                >
                                  {resolved.availability === 'AVAILABLE' ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : resolved.availability === 'UNAVAILABLE' || resolved.availability === 'STORAGE_UNAVAILABLE' ? (
                                    <AlertTriangle className="w-3 h-3" />
                                  ) : null}
                                  {resolved.availabilityBadge.label}
                                </span>
                                {resolved.integrityBadge && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] ${toneClasses[resolved.integrityBadge.tone]}`}
                                    title={resolved.integrityBadge.title}
                                  >
                                    {resolved.integrity === 'VERIFIED' ? (
                                      <FileCheck className="w-3 h-3" />
                                    ) : resolved.integrity === 'COMPROMISED' ? (
                                      <AlertTriangle className="w-3 h-3" />
                                    ) : null}
                                    {resolved.integrityBadge.label}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 block">
                                Subido por {doc.uploadedBy} el {new Date(doc.uploadedAt).toLocaleDateString()} ({doc.size})
                              </span>
                              {override?.detailMessage && (
                                <span className="text-[11px] text-slate-600 block">
                                  {override.detailMessage}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="pl-8 flex flex-wrap items-center gap-2">
                            {resolved.canVerify && (
                              <Button
                                variant="ghost"
                                size="sm"
                                type="button"
                                isLoading={verifyingDocId === doc.id}
                                onClick={() => handleVerifyDoc(doc)}
                                icon={<ShieldCheck className="w-3.5 h-3.5" />}
                              >
                                Verificar
                              </Button>
                            )}
                            {resolved.canDownload && (
                              <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                isLoading={downloadingDocId === doc.id}
                                onClick={() => handleDownloadDoc(doc)}
                                icon={<Download className="w-3.5 h-3.5" />}
                              >
                                Descargar
                              </Button>
                            )}
                            {canMutateDocType(doc.type) && (
                              <Button
                                variant="teal"
                                size="sm"
                                type="button"
                                onClick={() => handleOpenReplaceModal(doc)}
                                icon={<Upload className="w-3.5 h-3.5" />}
                              >
                                Reemplazar archivo
                              </Button>
                            )}
                            {canMutateDocType(doc.type) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                type="button"
                                onClick={() => handleOpenEditMetaModal(doc)}
                                icon={<Edit3 className="w-3.5 h-3.5" />}
                              >
                                Editar nombre
                              </Button>
                            )}
                            {resolved.canAnnul && canAnnulDocs && (
                              <Button
                                variant="danger"
                                size="sm"
                                type="button"
                                onClick={() => handleOpenAnnulModal(doc)}
                                icon={<Ban className="w-3.5 h-3.5" />}
                              >
                                Anular documento
                              </Button>
                            )}
                            {resolved.canRegularize && canMutateDocType(doc.type) && (
                              <Button
                                variant="teal"
                                size="sm"
                                type="button"
                                disabled={isUploadingDoc}
                                onClick={() => handleRegularizeDoc(doc)}
                                icon={<Upload className="w-3.5 h-3.5" />}
                              >
                                Regularizar (nueva versión)
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Sección 2: Historial Documental Diferenciado (Reemplazados y Anulados) */}
              {historicalDocs.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Historial Documental — Reemplazados y Anulados ({historicalDocs.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowHistoricalDocs((v) => !v)}
                      className="text-xs font-semibold text-[#0F6CBD] hover:underline"
                    >
                      {showHistoricalDocs ? 'Ocultar historial' : 'Mostrar historial'}
                    </button>
                  </div>

                  {showHistoricalDocs && (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg px-4 bg-slate-50/50">
                      {historicalDocs.map((doc) => {
                        const override = docStatusOverrides[doc.id];
                        const resolved = resolveDocumentStatus(doc, override);
                        const isAnnulled = resolved.lifecycle === 'ANNULLED';
                        const toneClasses: Record<string, string> = {
                          emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                          amber: 'bg-amber-50 text-amber-800 border-amber-200',
                          rose: 'bg-rose-50 text-rose-700 border-rose-200',
                          orange: 'bg-orange-50 text-orange-800 border-orange-200',
                          slate: 'bg-slate-100 text-slate-600 border-slate-200',
                        };

                        return (
                          <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div className="flex items-start gap-3 min-w-0">
                              {isAnnulled ? (
                                <Ban className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                              ) : (
                                <FileText className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`font-semibold truncate ${isAnnulled ? 'line-through text-slate-500' : 'text-slate-700'}`}>
                                    {doc.name}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 font-mono text-[10px] font-semibold">
                                    {doc.type} • v{doc.version ?? 1}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${toneClasses[resolved.lifecycleBadge.tone]}`}
                                    title={resolved.lifecycleBadge.title}
                                  >
                                    {resolved.lifecycleBadge.label}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] ${toneClasses[resolved.availabilityBadge.tone]}`}
                                    title={resolved.availabilityBadge.title}
                                  >
                                    {resolved.availabilityBadge.label}
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-500 block mt-0.5">
                                  Subido por {doc.uploadedBy} el {new Date(doc.uploadedAt).toLocaleDateString()} ({doc.size})
                                  {doc.sha256 ? ` · SHA-256: ${doc.sha256.slice(0, 12)}...` : ''}
                                </span>
                                {isAnnulled && (
                                  <div className="mt-1 p-2 rounded bg-rose-50/70 border border-rose-200 text-[11px] text-rose-900">
                                    <span className="font-semibold">
                                      Anulado por {doc.annulledBy || 'Autorizado'} ({doc.annulledRole || 'RBAC'})
                                      {doc.annulledAt ? ` el ${new Date(doc.annulledAt).toLocaleString('es-PE')}` : ''}:
                                    </span>{' '}
                                    {doc.annulledReason || 'Anulación lógica registrada en auditoría.'}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="shrink-0 flex flex-wrap items-center gap-2">
                              {isAnnulled && canMutateDocType(doc.type) && (
                                <Button
                                  variant="teal"
                                  size="sm"
                                  type="button"
                                  disabled={isUploadingDoc}
                                  onClick={() => handleRegularizeDoc(doc)}
                                  icon={<Upload className="w-3.5 h-3.5" />}
                                >
                                  Cargar nueva versión
                                </Button>
                              )}
                              {!isAnnulled && resolved.canDownload && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  type="button"
                                  isLoading={downloadingDocId === doc.id}
                                  onClick={() => handleDownloadDoc(doc)}
                                  icon={<Download className="w-3.5 h-3.5" />}
                                >
                                  Descargar histórica
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: 6. CERTIFICACION */}
      {activeTab === 'CERTIFICACION' && (
        <div className="space-y-6">
          <ExpedienteDigitalView lot={lot} certificate={certificate} />
          {!certificate && !isImmutableForEdit && (currentRole === 'SUPERADMIN' || currentRole === 'LOGISTICA') && (
            <div className="text-center p-6 bg-white border border-slate-200 rounded-xl shadow-sm">
              <Button variant="teal" size="lg" onClick={handleStartCert} icon={<Award className="w-5 h-5" />}>
                Iniciar Trámite de Certificación SANIPES
              </Button>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: 7. HISTORIAL */}
      {activeTab === 'HISTORIAL' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-3 text-xs text-slate-600">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-3">
            Trazabilidad de Etapas del Lote
          </h3>
          <div className="divide-y divide-slate-100">
            {lot.timeline.map((step, idx) => (
              <div key={idx} className="py-2.5 flex items-center justify-between">
                <span className="font-semibold text-slate-800">{step.stage}</span>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-slate-500">
                    {step.updatedAt ? new Date(step.updatedAt).toLocaleString('es-PE') : 'Pendiente'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px] text-slate-700">
                    {step.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      <QRCodeModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        lotCode={lot.code}
        productName={lot.production.productName}
        qrToken={lot.qrToken}
      />

      <EditLotModal
        isOpen={editModalOpen}
        lot={lot}
        onClose={() => setEditModalOpen(false)}
        onSave={async (payload) => {
          await updateLot(lot.id, payload);
          setOpSuccess(`Lote ${lot.code} actualizado correctamente.`);
        }}
        onNavigate={onNavigate}
      />

      <CancelLotModal
        isOpen={cancelModalOpen}
        lot={lot}
        onClose={() => setCancelModalOpen(false)}
        onConfirmCancel={async (reason, version) => {
          await cancelLot(lot.id, reason, version);
          setOpSuccess(`Lote ${lot.code} anulado lógicamente y registrado en auditoría.`);
        }}
        onNavigate={onNavigate}
      />

      <AnnulDocumentModal
        isOpen={Boolean(annulTargetDoc)}
        document={annulTargetDoc}
        lotCode={lot.code}
        isSubmitting={isAnnullingDoc}
        errorMsg={annulError}
        onClose={() => {
          if (!isAnnullingDoc) {
            setAnnulTargetDoc(null);
            setAnnulError(null);
          }
        }}
        onConfirm={handleConfirmAnnulDoc}
      />

      <ReplaceDocumentModal
        isOpen={Boolean(replaceTargetDoc)}
        document={replaceTargetDoc}
        lotCode={lot.code}
        isSubmitting={isReplacingDoc}
        errorMsg={replaceError}
        onClose={() => {
          if (!isReplacingDoc) {
            setReplaceTargetDoc(null);
            setReplaceError(null);
          }
        }}
        onConfirm={handleConfirmReplaceDoc}
      />

      <EditDocumentMetadataModal
        isOpen={Boolean(editMetaTargetDoc)}
        document={editMetaTargetDoc}
        lotCode={lot.code}
        isSubmitting={isEditingMetaDoc}
        errorMsg={editMetaError}
        onClose={() => {
          if (!isEditingMetaDoc) {
            setEditMetaTargetDoc(null);
            setEditMetaError(null);
          }
        }}
        onConfirm={handleConfirmEditMeta}
      />
    </div>
  );
};
