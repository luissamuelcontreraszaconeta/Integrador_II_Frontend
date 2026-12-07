import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { IncidentErrorPanel } from '../support/IncidentErrorPanel';
import { ApiError } from '../../services/apiClient';
import { Lot } from '../../types/lot';
import { Ban, AlertTriangle, X } from 'lucide-react';

interface CancelLotModalProps {
  isOpen: boolean;
  lot: Lot;
  onClose: () => void;
  onConfirmCancel: (reason: string, version?: number) => Promise<void>;
  onNavigate?: (path: string) => void;
}

export const CancelLotModal: React.FC<CancelLotModalProps> = ({
  isOpen,
  lot,
  onClose,
  onConfirmCancel,
  onNavigate,
}) => {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<{ message: string; status?: number; code?: string; reqId?: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setValidationError(null);
      setApiError(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setApiError(null);

    const trimmed = reason.trim();
    if (trimmed.length < 15) {
      setValidationError('El motivo de anulación es obligatorio y debe tener al menos 15 caracteres.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirmCancel(trimmed, lot.version);
      onClose();
    } catch (err: unknown) {
      const errObj = err as ApiError;
      setApiError({
        message: errObj?.message || 'No se pudo anular el lote.',
        status: errObj?.status,
        code: errObj?.errorCode,
        reqId: errObj?.technicalRequestId,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title={`Anular Lote ${lot.code}`}
      subtitle="Anulación lógica auditada — el registro se conserva en trazabilidad histórica y queda bloqueado para operaciones futuras"
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-left">
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-900">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Esta acción pasará el lote al estado ANULADO (CANCELLED).</p>
            <p className="mt-0.5 text-rose-800">
              No se eliminan datos físicamente. El motivo y el usuario responsable quedarán registrados en el historial del lote y en auditoría.
            </p>
          </div>
        </div>

        {validationError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            {validationError}
          </div>
        )}

        {apiError && (
          <IncidentErrorPanel
            title={`No se pudo anular el lote ${lot.code}`}
            message={apiError.message}
            httpStatus={apiError.status}
            errorCode={apiError.code}
            technicalRequestId={apiError.reqId}
            module="LOTES"
            route={`/lots/${lot.id}`}
            category="LOTS"
            lotId={Number(lot.id) || undefined}
            lotCode={lot.code}
            actionAttempted={`Anular lógicamente el lote ${lot.code}`}
            onDismiss={() => setApiError(null)}
            onNavigate={onNavigate}
          />
        )}

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
            Motivo de anulación (mínimo 15 caracteres) <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            required
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ejemplo: Lote registrado por error con especie incorrecta antes de la inspección organoléptica..."
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
          />
          <p className="text-[11px] text-slate-500 mt-1 text-right">{reason.trim().length}/500 caracteres</p>
        </div>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting} icon={<X className="w-4 h-4" />}>
            Cancelar
          </Button>
          <Button type="submit" variant="danger" isLoading={isSubmitting} icon={<Ban className="w-4 h-4" />}>
            Confirmar Anulación
          </Button>
        </div>
      </form>
    </Modal>
  );
};
