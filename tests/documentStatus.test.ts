import { describe, it, expect } from 'vitest';
import {
  evaluateRequiredCertificationDocuments,
  resolveDocumentStatus,
} from '../src/utils/documentStatus';

describe('OBS-RC3-01 — Estados semánticos de disponibilidad e integridad documental', () => {
  it('muestra disponibilidad e integridad NO comprobadas en tono neutro cuando solo existen metadatos', () => {
    const res = resolveDocumentStatus({
      hasPhysicalFile: true,
      sha256: '19e912d2dd3c3e299641c35d30cf3e924daa32a47c3ba14a551585762c4a6334',
      availabilityStatus: 'UNCHECKED',
      integrityStatus: 'UNCHECKED',
    });

    expect(res.availability).toBe('UNCHECKED');
    expect(res.integrity).toBe('UNCHECKED');
    expect(res.availabilityBadge.label).toBe('Disponibilidad no comprobada');
    expect(res.availabilityBadge.tone).toBe('slate');
    expect(res.integrityBadge?.label).toContain('Integridad no comprobada');
    expect(res.integrityBadge?.tone).toBe('slate'); // NUNCA verde sin verificación real
    expect(res.canVerify).toBe(true);
    expect(res.canDownload).toBe(true);
  });

  it('marca archivo disponible e integridad verificada en verde únicamente tras verificación real', () => {
    const res = resolveDocumentStatus(
      {
        hasPhysicalFile: true,
        sha256: '19e912d2dd3c3e299641c35d30cf3e924daa32a47c3ba14a551585762c4a6334',
      },
      {
        availabilityStatus: 'AVAILABLE',
        integrityStatus: 'VERIFIED',
      }
    );

    expect(res.availabilityBadge.label).toBe('Archivo disponible');
    expect(res.availabilityBadge.tone).toBe('emerald');
    expect(res.integrityBadge?.label).toContain('Integridad verificada');
    expect(res.integrityBadge?.tone).toBe('emerald');
    expect(res.canDownload).toBe(true);
    expect(res.canRegularize).toBe(false);
  });

  it('bloquea descarga, oculta badge verde y habilita regularización cuando el archivo físico no existe', () => {
    const res = resolveDocumentStatus(
      {
        hasPhysicalFile: true,
        sha256: '0000000000000000000000000000000000000000000000000000000000000000',
      },
      {
        availabilityStatus: 'UNAVAILABLE',
        integrityStatus: 'UNAVAILABLE',
      }
    );

    expect(res.availabilityBadge.label).toBe('Archivo no disponible');
    expect(res.availabilityBadge.tone).toBe('amber');
    expect(res.integrityBadge).toBeNull();
    expect(res.canDownload).toBe(false);
    expect(res.canRegularize).toBe(true);
  });

  it('distingue integridad comprometida y bloquea descarga permitiendo regularización', () => {
    const res = resolveDocumentStatus(
      { hasPhysicalFile: true, sha256: 'abcd1234' },
      { availabilityStatus: 'AVAILABLE', integrityStatus: 'COMPROMISED' }
    );

    expect(res.availabilityBadge.label).toBe('Archivo disponible');
    expect(res.integrityBadge?.label).toBe('Integridad comprometida');
    expect(res.integrityBadge?.tone).toBe('rose');
    expect(res.canDownload).toBe(false);
    expect(res.canRegularize).toBe(true);
  });

  it('distingue almacenamiento temporalmente inaccesible sin marcar archivo como inexistente', () => {
    const res = resolveDocumentStatus(
      { hasPhysicalFile: true, sha256: 'abcd1234' },
      { availabilityStatus: 'STORAGE_UNAVAILABLE', integrityStatus: 'STORAGE_UNAVAILABLE' }
    );

    expect(res.availabilityBadge.label).toBe('Almacenamiento temporalmente inaccesible');
    expect(res.availabilityBadge.tone).toBe('orange');
    expect(res.integrityBadge?.tone).toBe('orange');
    expect(res.canVerify).toBe(true);
    expect(res.canRegularize).toBe(false);
  });
});

describe('OBS-RC3-02 (Opción A) — Regla documental P0 (DECLARACION_JURADA + TICKET_PESAJE)', () => {
  const validDj = {
    type: 'DECLARACION_JURADA',
    active: true,
    hasPhysicalFile: true,
    sha256: '19e912d2dd3c3e299641c35d30cf3e924daa32a47c3ba14a551585762c4a6334',
    availabilityStatus: 'UNCHECKED' as const,
    integrityStatus: 'UNCHECKED' as const,
  };
  const validTp = {
    type: 'TICKET_PESAJE',
    active: true,
    hasPhysicalFile: true,
    sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    availabilityStatus: 'AVAILABLE' as const,
    integrityStatus: 'VERIFIED' as const,
  };

  it('rechaza ausencia de documentos, un solo tipo o dos documentos del mismo tipo', () => {
    expect(evaluateRequiredCertificationDocuments([]).compliant).toBe(false);
    expect(evaluateRequiredCertificationDocuments([validDj]).compliant).toBe(false);
    expect(evaluateRequiredCertificationDocuments([validTp]).compliant).toBe(false);
    expect(evaluateRequiredCertificationDocuments([validDj, { ...validDj }]).compliant).toBe(false);
  });

  it('rechaza documentos inactivos, sin archivo físico o corruptos', () => {
    expect(
      evaluateRequiredCertificationDocuments([validDj, { ...validTp, active: false }]).compliant
    ).toBe(false);
    expect(
      evaluateRequiredCertificationDocuments([
        validDj,
        { ...validTp, availabilityStatus: 'UNAVAILABLE' },
      ]).compliant
    ).toBe(false);
    expect(
      evaluateRequiredCertificationDocuments([
        validDj,
        { ...validTp, integrityStatus: 'COMPROMISED' },
      ]).compliant
    ).toBe(false);
  });

  it('distingue almacenamiento temporalmente inaccesible sin marcar el archivo como perdido', () => {
    const res = evaluateRequiredCertificationDocuments([
      validDj,
      { ...validTp, availabilityStatus: 'STORAGE_UNAVAILABLE', integrityStatus: 'STORAGE_UNAVAILABLE' },
    ]);
    expect(res.compliant).toBe(false);
    expect(res.storageTemporarilyUnavailable).toBe(true);
    expect(res.summary).toContain('temporalmente inaccesible');
  });

  it('aprueba cuando existen versiones activas y válidas de DECLARACION_JURADA y TICKET_PESAJE', () => {
    const res = evaluateRequiredCertificationDocuments([validDj, validTp]);
    expect(res.compliant).toBe(true);
    expect(res.hasDeclaracionJurada).toBe(true);
    expect(res.hasTicketPesaje).toBe(true);
  });
});

describe('OBS-RC4-01 (Bloque A2) — Anulación lógica documental y separación de estados', () => {
  const validDj = {
    type: 'DECLARACION_JURADA',
    active: true,
    documentStatus: 'ACTIVE' as const,
    hasPhysicalFile: true,
    sha256: '19e912d2dd3c3e299641c35d30cf3e924daa32a47c3ba14a551585762c4a6334',
    availabilityStatus: 'AVAILABLE' as const,
    integrityStatus: 'VERIFIED' as const,
  };
  const validTp = {
    type: 'TICKET_PESAJE',
    active: true,
    documentStatus: 'ACTIVE' as const,
    hasPhysicalFile: true,
    sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    availabilityStatus: 'AVAILABLE' as const,
    integrityStatus: 'VERIFIED' as const,
  };

  it('excluye documentos ANNULLED de requisitos P0 aunque conserven archivo disponible e íntegro', () => {
    const annulledDj = {
      ...validDj,
      active: false,
      documentStatus: 'ANNULLED' as const,
      operationalDownloadAllowed: false,
    };

    const evalRes = evaluateRequiredCertificationDocuments([annulledDj, validTp]);
    expect(evalRes.compliant).toBe(false);
    expect(evalRes.hasDeclaracionJurada).toBe(false);
    expect(evalRes.hasTicketPesaje).toBe(true);
  });

  it('bloquea descarga operativa de documentos ANNULLED manteniendo independiente su disponibilidad física', () => {
    const resolved = resolveDocumentStatus({
      hasPhysicalFile: true,
      sha256: '19e912d2dd3c3e299641c35d30cf3e924daa32a47c3ba14a551585762c4a6334',
      documentStatus: 'ANNULLED',
      active: false,
      operationalDownloadAllowed: false,
      availabilityStatus: 'AVAILABLE',
      integrityStatus: 'VERIFIED',
    });

    expect(resolved.lifecycle).toBe('ANNULLED');
    expect(resolved.lifecycleBadge.label).toBe('Documento anulado');
    expect(resolved.availability).toBe('AVAILABLE');
    expect(resolved.integrity).toBe('VERIFIED');
    expect(resolved.canDownload).toBe(false);
    expect(resolved.canAnnul).toBe(false);
  });

  it('diferencia ACTIVE, SUPERSEDED y ANNULLED y conserva STORAGE_UNAVAILABLE sin confundirlo con ANNULLED', () => {
    const superseded = resolveDocumentStatus({
      hasPhysicalFile: true,
      sha256: '19e912d2dd3c3e299641c35d30cf3e924daa32a47c3ba14a551585762c4a6334',
      documentStatus: 'SUPERSEDED',
      active: false,
      availabilityStatus: 'STORAGE_UNAVAILABLE',
      integrityStatus: 'STORAGE_UNAVAILABLE',
    });

    expect(superseded.lifecycle).toBe('SUPERSEDED');
    expect(superseded.lifecycleBadge.label).toBe('Versión reemplazada');
    expect(superseded.availability).toBe('STORAGE_UNAVAILABLE');
    expect(superseded.canAnnul).toBe(false);
  });
});
