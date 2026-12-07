/**
 * Utilidades de entrada numérica segura (BR-UAT-06).
 * Mantiene el valor como string durante la edición para evitar que borrar el campo
 * inserte automáticamente un "0" (Number("") === 0).
 */

export function sanitizeDecimalInput(raw: string, allowNegative = true): string {
  if (raw === '') return '';
  // Normalizar coma decimal a punto
  let normalized = raw.replace(/,/g, '.').replace(/\s+/g, '');

  let sign = '';
  if (allowNegative && normalized.startsWith('-')) {
    sign = '-';
    normalized = normalized.slice(1);
  } else if (normalized.startsWith('+')) {
    normalized = normalized.slice(1);
  }

  // Conservar solo dígitos y a lo sumo un punto decimal
  let result = '';
  let dotSeen = false;
  for (const ch of normalized) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (ch === '.' && !dotSeen) {
      dotSeen = true;
      result += '.';
    }
  }

  return sign + result;
}

export interface NumericValidationResult {
  valid: boolean;
  value?: number;
  error?: string;
}

export function parseTemperatureInput(raw: string): NumericValidationResult {
  const trimmed = raw.trim().replace(/,/g, '.');
  if (!trimmed) {
    return { valid: false, error: 'Ingrese la temperatura leída en °C.' };
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { valid: false, error: 'Formato inválido. Ejemplos válidos: -20.5, -18, 0, 4.2.' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: 'El valor ingresado no es un número válido.' };
  }
  if (parsed < -80 || parsed > 60) {
    return { valid: false, error: 'La temperatura debe estar en el rango físico admitido (-80.0 °C a +60.0 °C).' };
  }
  return { valid: true, value: parsed };
}

export function parsePositiveNumberInput(
  raw: string,
  fieldLabel = 'El valor'
): NumericValidationResult {
  const trimmed = raw.trim().replace(/,/g, '.');
  if (!trimmed) {
    return { valid: false, error: `${fieldLabel} es obligatorio.` };
  }
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) {
    return { valid: false, error: `${fieldLabel} debe ser un número positivo válido.` };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, error: `${fieldLabel} debe ser mayor que cero.` };
  }
  return { valid: true, value: parsed };
}

/**
 * Convierte la cantidad mostrada en UI hacia la unidad canónica de almacenamiento (pesoNetoKg)
 * evitando deriva de punto flotante IEEE-754 (p. ej. 19.99 * 1000).
 */
export function convertQuantityToNetWeightKg(quantity: number, unit: string): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  const normalizedUnit = (unit || 'TN').trim().toUpperCase();
  if (normalizedUnit === 'TN' || normalizedUnit === 'TON' || normalizedUnit === 'TONELADAS') {
    return Math.round(quantity * 1000 * 1000) / 1000;
  }
  return Math.round(quantity * 1000) / 1000;
}

/**
 * Convierte desde la unidad canónica (pesoNetoKg) hacia la unidad de presentación (TN o KG)
 * conservando precisión decimal sin redondear toneladas a enteros.
 */
export function convertNetWeightKgToQuantity(netWeightKg: number, unit: string): number {
  if (!Number.isFinite(netWeightKg) || netWeightKg <= 0) return 0;
  const normalizedUnit = (unit || 'TN').trim().toUpperCase();
  if (normalizedUnit === 'TN' || normalizedUnit === 'TON' || normalizedUnit === 'TONELADAS') {
    return Number((netWeightKg / 1000).toFixed(6));
  }
  return Number(netWeightKg.toFixed(3));
}

/**
 * Formatea pesos/cantidades preservando hasta 3 decimales significativos sin ceros finales
 * ni redondeo indebido (28.5 -> "28.5", 28.125 -> "28.125", 25 -> "25").
 */
export function formatWeightQuantity(quantity: number): string {
  if (!Number.isFinite(quantity)) return '0';
  return Number(quantity.toFixed(3)).toString();
}
