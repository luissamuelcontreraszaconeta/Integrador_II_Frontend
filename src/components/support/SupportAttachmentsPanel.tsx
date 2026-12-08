import React, { useRef, useState } from 'react';
import {
  Paperclip,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lock,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { Button } from '../ui/Button';
import type {
  SupportAttachmentItem,
  SupportAttachmentVisibility,
} from '../../types/incident';

interface SupportAttachmentsPanelProps {
  attachments: SupportAttachmentItem[];
  legacyAttachmentName?: string | null;
  legacyHasAttachment?: boolean;
  legacyJiraSynced?: boolean;
  canUpload?: boolean;
  isAdmin?: boolean;
  onDownload: (attachmentId?: number, filename?: string) => Promise<void>;
  onUploadFiles?: (files: File[], visibility: SupportAttachmentVisibility) => Promise<void>;
  onRetrySync?: () => Promise<void>;
}

const MAX_ATTACHMENTS = 5;

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SupportAttachmentsPanel: React.FC<SupportAttachmentsPanelProps> = ({
  attachments,
  legacyAttachmentName,
  legacyHasAttachment,
  legacyJiraSynced,
  canUpload = true,
  isAdmin = false,
  onDownload,
  onUploadFiles,
  onRetrySync,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [downloadingId, setDownloadingId] = useState<number | 'legacy' | null>(null);
  const [uploading, setUploading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [internalOnly, setInternalOnly] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasPendingSync = attachments.some(
    (a) => !a.piiPurged && a.syncStatus !== 'SYNCED'
  );
  const remainingSlots = Math.max(0, MAX_ATTACHMENTS - attachments.length);

  const handleDownloadClick = async (attId?: number, filename?: string) => {
    setActionError(null);
    setDownloadingId(attId ?? 'legacy');
    try {
      await onDownload(attId, filename);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo descargar la evidencia.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (selected.length === 0 || !onUploadFiles) return;
    if (selected.length > remainingSlots) {
      setActionError(`Solo puedes adjuntar hasta ${MAX_ATTACHMENTS} evidencias por ticket.`);
      return;
    }

    setActionError(null);
    setUploading(true);
    try {
      await onUploadFiles(selected, isAdmin && internalOnly ? 'INTERNAL' : 'PUBLIC');
      setInternalOnly(false);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudieron adjuntar las evidencias.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRetryClick = async () => {
    if (!onRetrySync) return;
    setActionError(null);
    setRetrying(true);
    try {
      await onRetrySync();
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo reintentar la sincronización con Jira.'
      );
    } finally {
      setRetrying(false);
    }
  };

  const renderSyncBadge = (att: SupportAttachmentItem) => {
    if (att.syncStatus === 'SYNCED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          Sincronizada con Jira
          {att.jiraAttachmentId ? ` (#${att.jiraAttachmentId})` : ''}
        </span>
      );
    }
    if (att.syncStatus === 'RETRY_PENDING') {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
          title={att.syncDetail || 'Pendiente de reintento automático'}
        >
          <Clock className="w-3 h-3" aria-hidden="true" />
          Reintento pendiente ({att.syncAttempts})
        </span>
      );
    }
    if (att.syncStatus === 'ERROR') {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
          title={att.syncDetail || 'Error de sincronización'}
        >
          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
          Error de sincronización
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-[#0F4C81] border border-sky-200">
        <Clock className="w-3 h-3" aria-hidden="true" />
        Pendiente de envío a Jira
      </span>
    );
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-[#0F6CBD]" aria-hidden="true" />
            Evidencias Adjuntas ({attachments.length || (legacyHasAttachment ? 1 : 0)}/{MAX_ATTACHMENTS})
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Almacenamiento privado persistente con SHA-256 y sincronización verificada hacia Jira Service Management.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && hasPendingSync && onRetrySync && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={retrying}
              onClick={handleRetryClick}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Reintentar envío a Jira
            </Button>
          )}
          {canUpload && onUploadFiles && remainingSlots > 0 && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                onChange={handleFilesSelected}
              />
              {isAdmin && (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">
                  <input
                    type="checkbox"
                    checked={internalOnly}
                    onChange={(e) => setInternalOnly(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F6CBD]"
                  />
                  <Lock className="w-3 h-3 text-amber-600" aria-hidden="true" />
                  Solo interno
                </label>
              )}
              <Button
                type="button"
                variant="teal"
                size="sm"
                isLoading={uploading}
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="w-3.5 h-3.5" />}
              >
                Adjuntar evidencia
              </Button>
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {actionError}
        </div>
      )}

      {attachments.length > 0 ? (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-4">
          {attachments.map((att) => {
            const isPdf = att.mimeType?.toLowerCase().includes('pdf');
            return (
              <div
                key={att.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {isPdf ? (
                    <FileText className="w-4 h-4 text-[#0F6CBD] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900 break-all">
                        {att.originalName}
                      </span>
                      {att.visibility === 'INTERNAL' && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                          <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                          Interno
                        </span>
                      )}
                      {renderSyncBadge(att)}
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {formatFileSize(att.fileSize)} · SHA-256: {att.sha256 ? `${att.sha256.slice(0, 12)}...` : '—'}
                    </p>
                    {att.syncDetail && att.syncStatus !== 'SYNCED' && (
                      <p className="text-[11px] text-amber-700">{att.syncDetail}</p>
                    )}
                  </div>
                </div>
                <div className="shrink-0">
                  {!att.piiPurged && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={downloadingId === att.id}
                      onClick={() => handleDownloadClick(att.id, att.originalName)}
                      icon={<Download className="w-3.5 h-3.5" />}
                    >
                      Descargar
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : legacyHasAttachment ? (
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-slate-800 truncate">
              {legacyAttachmentName || 'evidencia-adjunta'}
            </p>
            <p className="text-[11px] text-slate-500">
              {legacyJiraSynced ? 'Sincronizada con Jira' : 'Pendiente de sincronización con Jira'}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={downloadingId === 'legacy'}
            onClick={() => handleDownloadClick(undefined, legacyAttachmentName || undefined)}
            icon={<Download className="w-3.5 h-3.5" />}
          >
            Descargar
          </Button>
        </div>
      ) : (
        <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
          No se han adjuntado evidencias a este ticket. Puedes cargar imágenes (PNG/JPG/WEBP hasta 5 MB) o PDF (hasta 15 MB).
        </p>
      )}
    </div>
  );
};
