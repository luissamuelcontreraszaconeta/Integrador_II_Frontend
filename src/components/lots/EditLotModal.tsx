import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { IncidentErrorPanel } from '../support/IncidentErrorPanel';
import { ApiError } from '../../services/apiClient';
import { Lot, UnitType } from '../../types/lot';
import { formatWeightQuantity, parsePositiveNumberInput, sanitizeDecimalInput } from '../../utils/numericInput';
import { Save, X } from 'lucide-react';

interface EditLotModalProps {
  isOpen: boolean;
  lot: Lot;
  onClose: () => void;
  onSave: (payload: {
    version: number;
    quantity: number;
    unit: UnitType;
    portOfOrigin: string;
    productionLine: string;
    supplier: string;
    vesselName: string;
    receptionDate: string;
    shiftSupervisor: string;
    notes: string;
  }) => Promise<void>;
  onNavigate?: (path: string) => void;
}

export const EditLotModal: React.FC<EditLotModalProps> = ({
  isOpen,
  lot,
  onClose,
  onSave,
  onNavigate,
}) => {
  const [quantityStr, setQuantityStr] = useState(
    lot.production.quantity !== undefined ? formatWeightQuantity(lot.production.quantity) : ''
  );
  const [unit, setUnit] = useState<UnitType>(lot.production.unit || 'TN');
  const [supplier, setSupplier] = useState(lot.production.supplier || '');
  const [vesselName, setVesselName] = useState(lot.production.vesselName || '');
  const [portOfOrigin, setPortOfOrigin] = useState(lot.production.portOfOrigin || '');
  const [productionLine, setProductionLine] = useState(lot.production.productionLine || '');
  const [receptionDate, setReceptionDate] = useState(lot.production.receptionDate || '');
  const [shiftSupervisor, setShiftSupervisor] = useState(lot.production.shiftSupervisor || '');
  const [notes, setNotes] = useState(lot.production.notes || '');

  const [isSaving, setIsSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<{ message: string; status?: number; code?: string; reqId?: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuantityStr(
        lot.production.quantity !== undefined ? formatWeightQuantity(lot.production.quantity) : ''
      );
      setUnit(lot.production.unit || 'TN');
      setSupplier(lot.production.supplier || '');
      setVesselName(lot.production.vesselName || '');
      setPortOfOrigin(lot.production.portOfOrigin || '');
      setProductionLine(lot.production.productionLine || '');
      setReceptionDate(lot.production.receptionDate || '');
      setShiftSupervisor(lot.production.shiftSupervisor || '');
      setNotes(lot.production.notes || '');
      setValidationError(null);
      setApiError(null);
    }
  }, [isOpen, lot]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setApiError(null);

    const parsedQty = parsePositiveNumberInput(quantityStr, 'La cantidad / volumen');
    if (!parsedQty.valid || parsedQty.value === undefined) {
      setValidationError(parsedQty.error || 'Cantidad inválida.');
      return;
    }
    if (!portOfOrigin.trim()) {
      setValidationError('La planta / puerto de origen es obligatorio.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        version: lot.version ?? 0,
        quantity: parsedQty.value,
        unit,
        portOfOrigin: portOfOrigin.trim(),
        productionLine: productionLine.trim(),
        supplier: supplier.trim(),
        vesselName: vesselName.trim(),
        receptionDate: receptionDate.trim(),
        shiftSupervisor: shiftSupervisor.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err: unknown) {
      const errObj = err as ApiError;
      setApiError({
        message: errObj?.message || 'No se pudo actualizar el lote.',
        status: errObj?.status,
        code: errObj?.errorCode,
        reqId: errObj?.technicalRequestId,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isSaving ? () => {} : onClose}
      title={`Editar Lote ${lot.code}`}
      subtitle="Actualización controlada con bloqueo optimista (@Version) y registro en auditoría"
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-left">
        {validationError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            {validationError}
          </div>
        )}

        {apiError && (
          <IncidentErrorPanel
            title={`Error al actualizar lote ${lot.code}`}
            message={apiError.message}
            httpStatus={apiError.status}
            errorCode={apiError.code}
            technicalRequestId={apiError.reqId}
            module="LOTES"
            route={`/lots/${lot.id}`}
            category="LOTS"
            lotId={Number(lot.id) || undefined}
            lotCode={lot.code}
            actionAttempted={`Editar datos del lote ${lot.code}`}
            onDismiss={() => setApiError(null)}
            onNavigate={onNavigate}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="Cantidad / Volumen Total"
            type="text"
            inputMode="decimal"
            required
            value={quantityStr}
            onChange={(e) => setQuantityStr(sanitizeDecimalInput(e.target.value, false))}
            placeholder="Ej. 24.5"
          />
          <Select
            label="Unidad de Medida"
            value={unit}
            onChange={(e) => setUnit(e.target.value as UnitType)}
            options={[
              { value: 'TN', label: 'Toneladas Métricas (TN)' },
              { value: 'KG', label: 'Kilogramos (KG)' },
              { value: 'CAJAS', label: 'Cajas Master' },
              { value: 'PALLETS', label: 'Pallets' },
            ]}
          />
          <Input
            label="Proveedor / Armador Pesquero"
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
          />
          <Input
            label="Embarcación / Matrícula"
            value={vesselName}
            onChange={(e) => setVesselName(e.target.value)}
          />
          <Input
            label="Planta / Puerto de Origen"
            required
            value={portOfOrigin}
            onChange={(e) => setPortOfOrigin(e.target.value)}
          />
          <Input
            label="Línea de Producción"
            value={productionLine}
            onChange={(e) => setProductionLine(e.target.value)}
          />
          <Input
            label="Fecha de Producción / Recepción"
            type="date"
            value={receptionDate}
            onChange={(e) => setReceptionDate(e.target.value)}
          />
          <Input
            label="Supervisor / Responsable de Turno"
            value={shiftSupervisor}
            onChange={(e) => setShiftSupervisor(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1">
            Observaciones de Producción
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F6CBD]/20 focus:border-[#0F6CBD]"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSaving} icon={<X className="w-4 h-4" />}>
            Cancelar
          </Button>
          <Button type="submit" variant="teal" isLoading={isSaving} icon={<Save className="w-4 h-4" />}>
            Guardar Cambios
          </Button>
        </div>
      </form>
    </Modal>
  );
};
