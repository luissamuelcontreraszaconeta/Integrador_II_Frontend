import React, { useState, useEffect } from 'react';
import { LotDocument } from '../../types/lot';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Info, RefreshCw, Upload } from 'lucide-react';

interface ReplaceDocumentModalProps {
  isOpen: boolean;
  document: LotDocument | null;
  lotCode: string;
  isSubmitting: boolean;
  errorMsg?: string | null;
  onClose: () => void;
  onConfirm: (file: File, reason: string) => Promise<void>;
}

export const ReplaceDocumentModal: React.FC<ReplaceDocumentModalProps> = ({
  isOpen,
  document,
  lotCode,
  isSubmitting,
  errorMsg,
  onClose,
  onConfirm,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedFile(null);
      setReason('');
      setValidationError(null);
    }
  }, [isOpen, document?.id]);

  if (!isOpen || !document) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setValidationError('Debe seleccionar el nuevo archivo PDF que reemplazará la versión vigente.');
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
      setValidationError('Solo se admiten archivos en formato PDF (.pdf).');
      return;
    }
    const clean = reason.trim().replace(/\s+/g, ' ');
    if (clean.length < 15) {
      setValidationError('El motivo de reemplazo es obligatorio y debe contener al menos 15 caracteres descriptivos.');
      return;
    }
    const words = clean.split(' ').filter((w) => /[A-Za-zÀ-ÿ0-9]/.test(w));
    if (words.length < 2) {
      setValidationError('Ingrese una justificación real con al menos dos palabras descriptivas.');
      return;
    }
    setValidationError(null);
    await onConfirm(selectedFile, clean);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Reemplazar Archivo Documental (Nueva Versión)">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
          <div className="font-bold text-slate-900">Versión actual vigente:</div>
          <div>
            Lote: <span className="font-mono font-bold text-[#0F6CBD]">{lotCode}</span> · Tipo:{' '}
            <span className="font-mono font-semibold">{document.type}</span>
          </div>
          <div>
            Archivo vigente: <span className="font-semibold text-slate-900">{document.name}</span> (v
            {document.version ?? 1})
          </div>
          {document.sha256 && (
            <div className="font-mono text-[11px] text-slate-500">
              SHA-256 v{document.version ?? 1}: {document.sha256.slice(0, 16)}...
            </div>
          )}
        </div>

        <div className="p-3 rounded-lg border bg-sky-50 border-sky-200 text-sky-900 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          <p>
            Se creará la versión <strong>v{(document.version ?? 1) + 1}</strong> sin sobrescribir físicamente el
            archivo anterior. La versión actual pasará al historial como <strong>Reemplazada (SUPERSEDED)</strong>{' '}
            conservando su SHA-256. Si la nueva carga falla, el archivo vigente se mantiene intacto.
          </p>
        </div>

        {(validationError || errorMsg) && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
            {validationError || errorMsg}
          </div>
        )}

        <div>
          <label
            htmlFor="replace-doc-file"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1"
          >
            Nuevo archivo PDF *
          </label>
          <input
            id="replace-doc-file"
            type="file"
            accept="application/pdf,.pdf"
            required
            onChange={(e) => {
              setSelectedFile(e.target.files?.[0] || null);
              if (validationError) setValidationError(null);
            }}
            className="w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-semibold file:bg-white file:text-slate-700 hover:file:bg-slate-50"
          />
          {selectedFile && (
            <span className="text-[11px] text-emerald-700 mt-1 block font-medium">
              Seleccionado: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
            </span>
          )}
        </div>

        <div>
          <label
            htmlFor="replace-doc-reason"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1"
          >
            Motivo obligatorio de reemplazo (mínimo 15 caracteres) *
          </label>
          <textarea
            id="replace-doc-reason"
            required
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Ej. Se reemplaza archivo preliminar sin firma por Declaración Jurada firmada y sellada del lote."
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
          />
          <span className="text-[11px] text-slate-500 mt-1 block">
            {reason.trim().length}/500 caracteres · Quedará auditado con usuario, rol, fecha y SHA-256.
          </span>
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <Button variant="outline" size="md" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            variant="teal"
            size="md"
            type="submit"
            isLoading={isSubmitting}
            icon={isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          >
            Reemplazar y Crear v{(document.version ?? 1) + 1}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
