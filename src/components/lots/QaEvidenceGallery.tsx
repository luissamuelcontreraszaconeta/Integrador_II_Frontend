import React, { useEffect, useState } from 'react';
import { qualityService } from '../../services/qualityService';
import type { QaEvidenceItem } from '../../types/quality';
import { ImageOff, FileCheck, Eye, X, Loader2, AlertTriangle } from 'lucide-react';

interface QaEvidenceGalleryProps {
  lotId: string | number;
  inspectionId?: string | number;
  title?: string;
}

interface LoadedEvidence extends QaEvidenceItem {
  blobUrl?: string;
  loadError?: string;
  loading?: boolean;
}

export const QaEvidenceGallery: React.FC<QaEvidenceGalleryProps> = ({
  lotId,
  inspectionId,
  title = 'Evidencias Fotográficas de Inspección QA',
}) => {
  const [evidences, setEvidences] = useState<LoadedEvidence[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LoadedEvidence | null>(null);

  useEffect(() => {
    let cancelled = false;
    const createdBlobUrls: string[] = [];

    const loadAll = async () => {
      setLoadingList(true);
      setListError(null);
      try {
        const items = inspectionId
          ? await qualityService.getEvidencesByInspection(inspectionId)
          : await qualityService.getEvidencesByLot(lotId);

        if (cancelled) return;

        if (!items || items.length === 0) {
          setEvidences([]);
          setLoadingList(false);
          return;
        }

        setEvidences(items.map((item) => ({ ...item, loading: true })));
        setLoadingList(false);

        const resolved = await Promise.all(
          items.map(async (item): Promise<LoadedEvidence> => {
            try {
              const blobUrl = await qualityService.fetchEvidenceBlobUrl(item.id);
              createdBlobUrls.push(blobUrl);
              return { ...item, blobUrl, loading: false };
            } catch (err: any) {
              return {
                ...item,
                loading: false,
                loadError:
                  err?.message ||
                  'El archivo físico no está disponible en el servidor (puede requerir volver a cargarse).',
              };
            }
          })
        );

        if (!cancelled) {
          setEvidences(resolved);
        }
      } catch (err: any) {
        if (!cancelled) {
          setListError(err?.message || 'No se pudieron consultar las evidencias fotográficas.');
          setLoadingList(false);
        }
      }
    };

    loadAll();

    return () => {
      cancelled = true;
      createdBlobUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [lotId, inspectionId]);

  if (loadingList) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
        <Loader2 className="w-4 h-4 animate-spin text-[#0F6CBD]" />
        <span>Cargando evidencias fotográficas protegidas...</span>
      </div>
    );
  }

  if (listError) {
    return (
      <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
        <span>{listError}</span>
      </div>
    );
  }

  if (evidences.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
        <ImageOff className="w-4 h-4 text-slate-400 shrink-0" />
        <span>No se han adjuntado fotografías reales a esta inspección QA.</span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <span className="text-xs font-semibold text-slate-700 block">
        {title} ({evidences.length})
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {evidences.map((ev) => (
          <div
            key={ev.id}
            className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center gap-3"
          >
            {ev.loading ? (
              <div className="w-20 h-16 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
              </div>
            ) : ev.blobUrl ? (
              <button
                type="button"
                onClick={() => setLightbox(ev)}
                className="relative w-20 h-16 rounded-lg overflow-hidden border border-slate-200 shrink-0 group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]"
                title="Ampliar evidencia fotográfica"
              >
                <img
                  src={ev.blobUrl}
                  alt={ev.originalFileName || ev.fileName}
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center transition-colors">
                  <Eye className="w-4 h-4 text-white opacity-0 group-hover:opacity-100" />
                </span>
              </button>
            ) : (
              <div
                className="w-20 h-16 rounded-lg bg-amber-50 border border-amber-200 flex flex-col items-center justify-center text-amber-700 shrink-0 px-1 text-center"
                title={ev.loadError}
              >
                <ImageOff className="w-4 h-4" />
                <span className="text-[9px] font-semibold leading-tight mt-0.5">No disponible</span>
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-slate-800 truncate" title={ev.originalFileName || ev.fileName}>
                {ev.originalFileName || ev.fileName}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {ev.uploadedBy} • {ev.uploadedAt ? new Date(ev.uploadedAt).toLocaleDateString() : ''}
              </p>
              {ev.blobUrl && ev.sha256 ? (
                <span className="inline-flex items-center gap-1 text-[9px] text-emerald-700 font-mono bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                  <FileCheck className="w-2.5 h-2.5" />
                  SHA-256: {ev.sha256.slice(0, 10)}...
                </span>
              ) : ev.loadError ? (
                <span className="inline-flex items-center gap-1 text-[10px] text-amber-800 font-medium">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  Archivo físico no disponible
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {lightbox && lightbox.blobUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-xs"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative bg-white rounded-2xl max-w-3xl w-full p-4 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h4 className="text-sm font-bold text-slate-900 truncate">
                {lightbox.originalFileName || lightbox.fileName}
              </h4>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                aria-label="Cerrar vista ampliada"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 flex items-center justify-center bg-slate-950 rounded-xl overflow-hidden max-h-[70vh]">
              <img
                src={lightbox.blobUrl}
                alt={lightbox.originalFileName || lightbox.fileName}
                className="max-h-[68vh] object-contain"
              />
            </div>
            <div className="mt-3 space-y-1.5 text-xs">
              {lightbox.description && (
                <p className="text-slate-700 bg-slate-50 p-2 rounded-lg">
                  <strong>Descripción:</strong> {lightbox.description}
                </p>
              )}
              {lightbox.sha256 && (
                <p className="text-[10px] text-slate-500 font-mono bg-slate-100 p-1.5 rounded truncate">
                  <strong>SHA-256:</strong> {lightbox.sha256}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
