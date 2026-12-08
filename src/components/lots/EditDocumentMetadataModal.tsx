import React, { useState, useEffect } from 'react';
import { LotDocument } from '../../types/lot';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Edit3, ShieldCheck } from 'lucide-react';

interface EditDocumentMetadataModalProps {
  isOpen: boolean;
  document: LotDocument | null;
  lotCode: string;
  isSubmitting: boolean;
  errorMsg?: string | null;
  onClose: () => void;
  onConfirm: (name: string, reason: string) => Promise<void>;
}

export const EditDocumentMetadataModal: React.FC<EditDocumentMetadataModalProps> = ({
  isOpen,
  document,
  lotCode,
  isSubmitting,
  errorMsg,
  onClose,
  onConfirm,
}) => {
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && document) {
      setName(document.name || '');
      setReason('');
      setValidationError(null);
    }
  }, [isOpen, document]);

  if (!isOpen || !document) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 5) {
      setValidationError('El nombre descriptivo debe tener al menos 5 caracteres.');
      return;
    }
    const cleanReason = reason.trim().replace(/\s+/g, ' ');
    if (cleanReason.length < 15) {
      setValidationError('El motivo de edición es obligatorio y debe contener al menos 15 caracteres.');
      return;
    }
    setValidationError(null);
    await onConfirm(cleanName, cleanReason);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Editar Metadatos Documentales Permitidos">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
          <div>
            Lote: <span className="font-mono font-bold text-[#0F6CBD]">{lotCode}</span> · Documento:{' '}
            <span className="font-mono font-semibold">
              {document.type} • v{document.version ?? 1}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Tipo documental, versión, fecha de carga y hash SHA-256 son inmutables para preservar la trazabilidad.
            </span>
          </div>
        </div>

        {(validationError || errorMsg) && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
            {validationError || errorMsg}
          </div>
        )}

        <Input
          label="Nombre descriptivo del archivo (.pdf)"
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (validationError) setValidationError(null);
          }}
          helperText="Se conservará la extensión .pdf sin modificar el binario ni su SHA-256."
        />

        <div>
          <label
            htmlFor="edit-meta-reason"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1"
          >
            Motivo obligatorio de edición (mínimo 15 caracteres) *
          </label>
          <textarea
            id="edit-meta-reason"
            required
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Ej. Estandarización del nombre visible del documento conforme al código del lote."
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
          <Button variant="outline" size="md" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="md"
            type="submit"
            isLoading={isSubmitting}
            icon={<Edit3 className="w-4 h-4" />}
          >
            Guardar Nombre
          </Button>
        </div>
      </form>
    </Modal>
  );
};
