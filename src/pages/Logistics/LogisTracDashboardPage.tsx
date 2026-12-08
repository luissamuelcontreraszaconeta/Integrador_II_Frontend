import React from 'react';
import { useLots } from '../../context/LotContext';
import { PageHeader } from '../../components/layout/PageHeader';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Button } from '../../components/ui/Button';
import { Lot } from '../../types/lot';
import { getColdChainEvaluation } from '../../utils/coldChainStatus';
import { evaluateRequiredCertificationDocuments, getDocumentLifecycleStatus } from '../../utils/documentStatus';
import { CheckCircle2, XCircle, Clock, Eye, Award, Truck } from 'lucide-react';

interface LogisTracDashboardPageProps {
  onNavigate: (path: string) => void;
}

export const LogisTracDashboardPage: React.FC<LogisTracDashboardPageProps> = ({ onNavigate }) => {
  const { lots, refreshData } = useLots();

  React.useEffect(() => {
    refreshData();
  }, [refreshData]);

  const columns: Column<Lot>[] = [
    {
      header: 'Código Lote',
      accessorKey: 'code',
      cell: (item) => (
        <div>
          <button
            onClick={() => onNavigate(`/lots/${item.id}`)}
            className="font-bold text-[#0F6CBD] hover:underline cursor-pointer"
          >
            {item.code}
          </button>
          <span className="text-[10px] text-slate-500 block">{item.production.productName}</span>
        </div>
      ),
    },
    {
      header: 'Producción',
      cell: () => (
        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-xs">
          <CheckCircle2 className="w-3.5 h-3.5" /> Completa
        </span>
      ),
    },
    {
      header: 'Calidad QA',
      cell: (item) => (
        item.qa?.organolepticResult === 'CONFORME' ? (
          <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" /> Conforme
          </span>
        ) : item.qa ? (
          <span className="inline-flex items-center gap-1 text-rose-600 font-bold text-xs">
            <XCircle className="w-3.5 h-3.5" /> Observado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-amber-600 font-bold text-xs">
            <Clock className="w-3.5 h-3.5" /> Pendiente
          </span>
        )
      ),
    },
    {
      header: 'Cadena Frío',
      cell: (item) => {
        const cold = getColdChainEvaluation(item);
        if (cold.compliant) {
          return (
            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-xs" title={cold.detail}>
              <CheckCircle2 className="w-3.5 h-3.5" /> {cold.shortLabel}
            </span>
          );
        }
        if (cold.tone === 'amber' || cold.tone === 'slate') {
          return (
            <span className="inline-flex items-center gap-1 text-amber-700 font-bold text-xs" title={cold.detail}>
              <Clock className="w-3.5 h-3.5" /> {cold.shortLabel}
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 text-rose-600 font-bold text-xs" title={cold.detail}>
            <XCircle className="w-3.5 h-3.5" /> {cold.shortLabel}
          </span>
        );
      },
    },
    {
      header: 'Documentación',
      cell: (item) => {
        const docEval = evaluateRequiredCertificationDocuments(item.documents);
        const activeDocsCount = (item.documents || []).filter(
          (d) => d.active !== false && getDocumentLifecycleStatus(d) === 'ACTIVE'
        ).length;
        return docEval.compliant ? (
          <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-xs" title={docEval.summary}>
            <CheckCircle2 className="w-3.5 h-3.5" /> Completa ({activeDocsCount})
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-amber-600 font-bold text-xs" title={docEval.summary}>
            <Clock className="w-3.5 h-3.5" /> Faltantes
          </span>
        );
      },
    },
    {
      header: 'Certificación SANIPES',
      cell: (item) => <StatusBadge status={item.status} size="sm" />,
    },
    {
      header: 'Acciones Logísticas',
      cell: (item) => (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate(`/lots/${item.id}`)}
            icon={<Eye className="w-3.5 h-3.5" />}
          >
            Detalle Lote
          </Button>
          {(item.status === 'READY_FOR_CERTIFICATION' || item.status === 'VALIDATION_PENDING') && (
            <Button
              variant="teal"
              size="sm"
              onClick={() => onNavigate(`/certification`)}
              icon={<Award className="w-3.5 h-3.5" />}
            >
              Certificar
            </Button>
          )}
          {(item.status === 'CERTIFIED' || item.status === 'READY_FOR_DISPATCH') && (
            <Button
              variant="teal"
              size="sm"
              onClick={() => onNavigate(`/dispatch/${item.id}`)}
              icon={<Truck className="w-3.5 h-3.5" />}
            >
              Despachar
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="LogisTrac | Matriz de Preparación Logística"
        subtitle="Consolidación de estado integral por lote previa a certificación y autorización de despacho"
        breadcrumbs={[{ label: 'Inicio', onClick: () => onNavigate('/dashboard') }, { label: 'LogisTrac' }]}
      />

      <div className="space-y-4">
        <h3 className="text-base font-bold text-slate-900">Matriz Integral de Lotes Pesqueros</h3>
        <DataTable columns={columns} data={lots} keyExtractor={(item) => item.id} />
      </div>
    </div>
  );
};
