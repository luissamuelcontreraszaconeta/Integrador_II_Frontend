import {
  DocumentAvailabilityStatus,
  DocumentIntegrityStatus,
  LotDocument,
} from '../types/lot';

export interface DocumentStatusBadgeMeta {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'orange';
  title: string;
}

export interface ResolvedDocumentStatus {
  availability: DocumentAvailabilityStatus;
  integrity: DocumentIntegrityStatus;
  availabilityBadge: DocumentStatusBadgeMeta;
  integrityBadge: DocumentStatusBadgeMeta | null;
  canDownload: boolean;
  canVerify: boolean;
  canRegularize: boolean;
}

/**
 * Resuelve los estados semánticos de disponibilidad e integridad de un documento (OBS-RC3-01).
 * Nunca presenta un hash registrado en metadatos como integridad verificada en verde
 * sin verificación real contra el contenido binario.
 */
export function resolveDocumentStatus(
  doc: Pick<LotDocument, 'hasPhysicalFile' | 'sha256' | 'availabilityStatus' | 'integrityStatus'>,
  override?: {
    availabilityStatus?: DocumentAvailabilityStatus;
    integrityStatus?: DocumentIntegrityStatus;
  }
): ResolvedDocumentStatus {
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

  return {
    availability,
    integrity,
    availabilityBadge,
    integrityBadge,
    canDownload: availability !== 'UNAVAILABLE' && integrity !== 'COMPROMISED',
    canVerify: Boolean(doc.hasPhysicalFile) && availability !== 'UNAVAILABLE',
    canRegularize: availability === 'UNAVAILABLE' || integrity === 'COMPROMISED',
  };
}
