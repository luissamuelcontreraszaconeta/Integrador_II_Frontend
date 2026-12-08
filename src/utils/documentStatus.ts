import {
  DocumentAvailabilityStatus,
  DocumentIntegrityStatus,
  DocumentLifecycleStatus,
  LotDocument,
} from '../types/lot';

export interface DocumentStatusBadgeMeta {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'orange';
  title: string;
}

export interface ResolvedDocumentStatus {
  lifecycle: DocumentLifecycleStatus;
  lifecycleBadge: DocumentStatusBadgeMeta;
  availability: DocumentAvailabilityStatus;
  integrity: DocumentIntegrityStatus;
  availabilityBadge: DocumentStatusBadgeMeta;
  integrityBadge: DocumentStatusBadgeMeta | null;
  canDownload: boolean;
  canVerify: boolean;
  canRegularize: boolean;
  canAnnul: boolean;
}

export function getDocumentLifecycleStatus(
  doc: Pick<LotDocument, 'documentStatus' | 'active'>
): DocumentLifecycleStatus {
  if (doc.documentStatus === 'ANNULLED') return 'ANNULLED';
  if (doc.documentStatus === 'SUPERSEDED' || doc.active === false) return 'SUPERSEDED';
  return 'ACTIVE';
}

/**
 * Resuelve los estados semánticos de ciclo de vida documental (OBS-RC4-01)
 * e independientemente la disponibilidad física e integridad del archivo (OBS-RC3-01).
 * Nunca confunde estado documental (ACTIVE/SUPERSEDED/ANNULLED) con disponibilidad física/integridad.
 */
export function resolveDocumentStatus(
  doc: Pick<
    LotDocument,
    'hasPhysicalFile' | 'sha256' | 'availabilityStatus' | 'integrityStatus' | 'documentStatus' | 'active' | 'operationalDownloadAllowed'
  >,
  override?: {
    availabilityStatus?: DocumentAvailabilityStatus;
    integrityStatus?: DocumentIntegrityStatus;
  }
): ResolvedDocumentStatus {
  const lifecycle = getDocumentLifecycleStatus(doc);
  let lifecycleBadge: DocumentStatusBadgeMeta;
  switch (lifecycle) {
    case 'ANNULLED':
      lifecycleBadge = {
        label: 'Documento anulado',
        tone: 'rose',
        title: 'Anulado lógicamente; excluido de requisitos P0 y de descargas operativas ordinarias.',
      };
      break;
    case 'SUPERSEDED':
      lifecycleBadge = {
        label: 'Versión reemplazada',
        tone: 'slate',
        title: 'Reemplazado por una versión más reciente; conservado en el historial inmutable.',
      };
      break;
    case 'ACTIVE':
    default:
      lifecycleBadge = {
        label: 'Vigente',
        tone: 'emerald',
        title: 'Versión operativa vigente del documento en el expediente.',
      };
      break;
  }
  const availability: DocumentAvailabilityStatus =
    override?.availabilityStatus ??
    doc.availabilityStatus ??
    (doc.hasPhysicalFile ? 'UNCHECKED' : 'UNAVAILABLE');

  const integrity: DocumentIntegrityStatus =
    override?.integrityStatus ??
    doc.integrityStatus ??
    (availability === 'UNAVAILABLE'
      ? 'UNAVAILABLE'
      : availability === 'STORAGE_UNAVAILABLE'
      ? 'STORAGE_UNAVAILABLE'
      : doc.sha256
      ? 'UNCHECKED'
      : 'UNAVAILABLE');

  let availabilityBadge: DocumentStatusBadgeMeta;
  switch (availability) {
    case 'AVAILABLE':
      availabilityBadge = {
        label: 'Archivo disponible',
        tone: 'emerald',
        title: 'Archivo físico confirmado en almacenamiento persistente.',
      };
      break;
    case 'UNAVAILABLE':
      availabilityBadge = {
        label: 'Archivo no disponible',
        tone: 'amber',
        title: 'El archivo físico no existe en almacenamiento. El registro histórico se conserva y puede regularizarse cargando una nueva versión.',
      };
      break;
    case 'STORAGE_UNAVAILABLE':
      availabilityBadge = {
        label: 'Almacenamiento temporalmente inaccesible',
        tone: 'orange',
        title: 'No se pudo consultar el almacenamiento persistente en este momento. Intente nuevamente.',
      };
      break;
    default:
      availabilityBadge = {
        label: 'Disponibilidad no comprobada',
        tone: 'slate',
        title: 'Referencia registrada en metadatos; use "Verificar" o "Descargar" para comprobar el archivo físico bajo demanda.',
      };
      break;
  }

  let integrityBadge: DocumentStatusBadgeMeta | null = null;
  switch (integrity) {
    case 'VERIFIED':
      integrityBadge = {
        label: doc.sha256
          ? `Integridad verificada (${doc.sha256.slice(0, 10)}...)`
          : 'Integridad verificada',
        tone: 'emerald',
        title: 'Hash SHA-256 recalculado sobre el binario coincide exactamente con el registrado.',
      };
      break;
    case 'COMPROMISED':
      integrityBadge = {
        label: 'Integridad comprometida',
        tone: 'rose',
        title: 'ALERTA: El contenido binario no coincide con el hash SHA-256 registrado.',
      };
      break;
    case 'STORAGE_UNAVAILABLE':
      integrityBadge = {
        label: 'Integridad no verificable (almacenamiento inaccesible)',
        tone: 'orange',
        title: 'No se pudo comprobar SHA-256 porque el almacenamiento no respondió.',
      };
      break;
    case 'UNCHECKED':
      integrityBadge = {
        label: doc.sha256
          ? `Integridad no comprobada (SHA-256: ${doc.sha256.slice(0, 10)}...)`
          : 'Integridad no comprobada',
        tone: 'slate',
        title: 'Existe un hash SHA-256 en metadatos, pero aún no se ha verificado contra el archivo físico.',
      };
      break;
    case 'UNAVAILABLE':
    default:
      integrityBadge = null;
      break;
  }

  const isAnnulled = lifecycle === 'ANNULLED';
  const operationalDownloadBlocked = isAnnulled || doc.operationalDownloadAllowed === false;

  return {
    lifecycle,
    lifecycleBadge,
    availability,
    integrity,
    availabilityBadge,
    integrityBadge,
    canDownload: !operationalDownloadBlocked && availability !== 'UNAVAILABLE' && integrity !== 'COMPROMISED',
    canVerify: Boolean(doc.hasPhysicalFile) && availability !== 'UNAVAILABLE',
    canRegularize: !isAnnulled && (availability === 'UNAVAILABLE' || integrity === 'COMPROMISED'),
    canAnnul: lifecycle === 'ACTIVE',
  };
}

export const REQUIRED_CERTIFICATION_DOC_TYPES = [
  { type: 'DECLARACION_JURADA', label: 'Declaración Jurada de Origen' },
  { type: 'TICKET_PESAJE', label: 'Ticket de Pesaje' },
] as const;

export interface MandatoryDocumentsEvaluation {
  compliant: boolean;
  storageTemporarilyUnavailable: boolean;
  hasDeclaracionJurada: boolean;
  hasTicketPesaje: boolean;
  missingOrInvalidLabels: string[];
  summary: string;
}

/**
 * Regla documental P0 centralizada en cliente (OBS-RC3-02 Opción A):
 * Exige al menos una versión activa con archivo físico válido (no UNAVAILABLE ni COMPROMISED)
 * para DECLARACION_JURADA y para TICKET_PESAJE. Dos documentos del mismo tipo NO satisfacen el requisito.
 */
export function evaluateRequiredCertificationDocuments(
  documents: Pick<
    LotDocument,
    'type' | 'active' | 'documentStatus' | 'hasPhysicalFile' | 'sha256' | 'availabilityStatus' | 'integrityStatus'
  >[]
): MandatoryDocumentsEvaluation {
  const activeDocs = (documents || []).filter(
    (d) => d.active !== false && getDocumentLifecycleStatus(d) === 'ACTIVE'
  );
  let storageTemporarilyUnavailable = false;
  const missingOrInvalidLabels: string[] = [];

  const checkType = (reqType: string, label: string): boolean => {
    const matching = activeDocs.filter(
      (d) => (d.type || '').trim().toUpperCase() === reqType
    );
    if (matching.length === 0) {
      missingOrInvalidLabels.push(`${label} (faltante)`);
      return false;
    }

    let sawStorageOutage = false;
    let sawCompromised = false;
    let sawUnavailable = false;

    for (const doc of matching) {
      const resolved = resolveDocumentStatus(doc);
      if (
        resolved.availability === 'STORAGE_UNAVAILABLE' ||
        resolved.integrity === 'STORAGE_UNAVAILABLE'
      ) {
        sawStorageOutage = true;
        storageTemporarilyUnavailable = true;
        continue;
      }
      if (resolved.integrity === 'COMPROMISED') {
        sawCompromised = true;
        continue;
      }
      if (resolved.availability === 'UNAVAILABLE' || !doc.hasPhysicalFile || !doc.sha256) {
        sawUnavailable = true;
        continue;
      }
      return true;
    }

    if (sawStorageOutage) {
      missingOrInvalidLabels.push(`${label} (almacenamiento temporalmente inaccesible)`);
    } else if (sawCompromised) {
      missingOrInvalidLabels.push(`${label} (integridad SHA-256 comprometida)`);
    } else if (sawUnavailable) {
      missingOrInvalidLabels.push(`${label} (archivo físico no disponible)`);
    } else {
      missingOrInvalidLabels.push(`${label} (no válido)`);
    }
    return false;
  };

  const hasDeclaracionJurada = checkType('DECLARACION_JURADA', 'Declaración Jurada de Origen');
  const hasTicketPesaje = checkType('TICKET_PESAJE', 'Ticket de Pesaje');
  const compliant = hasDeclaracionJurada && hasTicketPesaje && !storageTemporarilyUnavailable;

  let summary: string;
  if (compliant) {
    summary = 'Expediente completo: Declaración Jurada de Origen y Ticket de Pesaje activos (el backend verifica disponibilidad e integridad SHA-256 al certificar).';
  } else if (storageTemporarilyUnavailable) {
    summary = 'Almacenamiento temporalmente inaccesible: no es posible verificar la documentación obligatoria sin marcar archivos como perdidos.';
  } else {
    summary = `Pendiente: ${missingOrInvalidLabels.join(' · ')}.`;
  }

  return {
    compliant,
    storageTemporarilyUnavailable,
    hasDeclaracionJurada,
    hasTicketPesaje,
    missingOrInvalidLabels,
    summary,
  };
}
