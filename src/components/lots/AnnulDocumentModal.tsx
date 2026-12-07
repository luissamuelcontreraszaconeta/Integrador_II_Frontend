import React, { useState, useEffect } from 'react';
import { LotDocument } from '../../types/lot';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { AlertTriangle, Ban, ShieldAlert } from 'lucide-react';

interface AnnulDocumentModalProps {
  isOpen: boolean;
  document: LotDocument | null;
  lotCode: string;
  isSubmitting: boolean;
  errorMsg?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const MANDATORY_P0_TYPES = new Set(['DECLARACION_JURADA', 'TICKET_PESAJE']);

export const AnnulDocumentModal: React.FC<AnnulDocumentModalProps> = ({
  isOpen,
  document,
  lotCode,
  isSubmitting,
  errorMsg,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setValidationError(null);
    }
  }, [isOpen, document?.id]);

  if (!isOpen || !document) return null;

  const isMandatoryP0 = MANDATORY_P0_TYPES.has((document.type || '').toUpperCase());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim().replace(/\s+/g, ' ');
    if (clean.length < 15) {
      setValidationError('El motivo de anulación es obligatorio y debe tener al menos 15 caracteres descriptivos.');
      return;
    }
    const words = clean.split(' ').filter((w) => /[A-Za-zÀ-ÿ0-9]/.test(w));
    if (words.length < 2) {
      setValidationError('Ingrese una justificación real con al menos dos palabras descriptivas.');
      return;
    }
    setValidationError(null);
    await onConfirm(clean);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Anular Documento Lógicamente (OBS-RC4-01)"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
          <div className="font-bold text-slate-900">Documento seleccionado:</div>
          <div>
            Lote: <span className="font-mono font-bold text-[#0F6CBD]">{lotCode}</span>
          </div>
          <div>
            Archivo: <span className="font-semibold text-slate-900">{document.name}</span>{' '}
            <span className="font-mono text-slate-600">
              ({document.type} • v{document.version ?? 1})
            </span>
          </div>
          {document.sha256 && (
            <div className="font-mono text-[11px] text-slate-500">
              SHA-256 histórico preservado: {document.sha256.slice(0, 16)}...
            </div>
          )}
        </div>

        <div
          className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
            isMandatoryP0
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          {isMandatoryP0 ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            {isMandatoryP0 ? (
              <>
                <p className="font-bold">Impacto en requisitos P0 de certificación y despacho</p>
                <p>
                  Al anular <strong>{document.type}</strong>, este documento quedará excluido de la validación P0 y
                  bloqueado para descargas operativas. Si el lote estaba en preparación o trámite de certificación sin
                  otra versión vigente, pasará a <strong>OBSERVADO</strong> hasta cargar una nueva versión válida.
                </p>
              </>
            ) : (
              <p>
                La anulación es lógica e irreversible: el documento quedará bloqueado para descargas operativas pero
                conservará su registro, hash SHA-256 y bitácora en el historial inmutable.
              </p>
            )}
          </div>
        </div>

        {(validationError || errorMsg) && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
            {validationError || errorMsg}
          </div>
        )}

        <div>
          <label
            htmlFor="annul-doc-reason"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1"
          >
            Motivo obligatorio de anulación (mínimo 15 caracteres) *
          </label>
          <textarea
            id="annul-doc-reason"
            required
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Ej. Se cargó un archivo incorrecto por error operativo; corresponde subir la Declaración Jurada firmada del lote."
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
          />
          <span className="text-[11px] text-slate-500 mt-1 block">
            {reason.trim().length}/500 caracteres · Esta acción quedará auditada con su usuario, rol y fecha.
          </span>
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <Button variant="outline" size="md" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            size="md"
            type="submit"
            isLoading={isSubmitting}
            icon={<Ban className="w-4 h-4" />}
          >
            Confirmar Anulación Lógica
          </Button>
        </div>
      </form>
    </Modal>
  );
};
