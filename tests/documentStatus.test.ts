import { describe, it, expect } from 'vitest';
import { resolveDocumentStatus } from '../src/utils/documentStatus';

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
