import { describe, it, expect } from 'vitest';
import {
  sanitizeDecimalInput,
  parseTemperatureInput,
  parsePositiveNumberInput,
  convertQuantityToNetWeightKg,
  convertNetWeightKgToQuantity,
  formatWeightQuantity,
} from '../src/utils/numericInput';

describe('BR-UAT-06 — Entrada manual de temperatura y valores numéricos', () => {
  it('mantiene cadena vacía al borrar el campo y nunca inserta 0', () => {
    expect(sanitizeDecimalInput('', true)).toBe('');
    expect(sanitizeDecimalInput('-', true)).toBe('-');
    expect(sanitizeDecimalInput('-18', true)).toBe('-18');
    expect(sanitizeDecimalInput('-18.5', true)).toBe('-18.5');
    expect(sanitizeDecimalInput('-18,5', true)).toBe('-18.5');
    expect(sanitizeDecimalInput('0', true)).toBe('0');
    expect(sanitizeDecimalInput('+4.2', true)).toBe('4.2');
  });

  it('valida temperaturas válidas dentro del rango físico [-80, 60]', () => {
    expect(parseTemperatureInput('-20.5')).toEqual({ valid: true, value: -20.5 });
    expect(parseTemperatureInput('-18')).toEqual({ valid: true, value: -18 });
    expect(parseTemperatureInput('0')).toEqual({ valid: true, value: 0 });
    expect(parseTemperatureInput('4,25')).toEqual({ valid: true, value: 4.25 });
  });

  it('rechaza valores vacíos, incompletos o fuera de rango físico', () => {
    expect(parseTemperatureInput('').valid).toBe(false);
    expect(parseTemperatureInput('-').valid).toBe(false);
    expect(parseTemperatureInput('-85').valid).toBe(false);
    expect(parseTemperatureInput('70').valid).toBe(false);
    expect(parseTemperatureInput('abc').valid).toBe(false);
  });

  it('valida cantidades positivas para registro y edición de lotes', () => {
    expect(parsePositiveNumberInput('24.5')).toEqual({ valid: true, value: 24.5 });
    expect(parsePositiveNumberInput('28.125')).toEqual({ valid: true, value: 28.125 });
    expect(parsePositiveNumberInput('').valid).toBe(false);
    expect(parsePositiveNumberInput('0').valid).toBe(false);
    expect(parsePositiveNumberInput('-5').valid).toBe(false);
  });

  it('conserva precisión decimal kg <-> TN sin redondear toneladas (28.5 TN, 28.125 TN, enteros)', () => {
    expect(convertQuantityToNetWeightKg(28.5, 'TN')).toBe(28500);
    expect(convertNetWeightKgToQuantity(28500, 'TN')).toBe(28.5);
    expect(formatWeightQuantity(28.5)).toBe('28.5');

    expect(convertQuantityToNetWeightKg(28.125, 'TN')).toBe(28125);
    expect(convertNetWeightKgToQuantity(28125, 'TN')).toBe(28.125);
    expect(formatWeightQuantity(28.125)).toBe('28.125');

    expect(convertQuantityToNetWeightKg(25, 'TN')).toBe(25000);
    expect(convertNetWeightKgToQuantity(25000, 'TN')).toBe(25);
    expect(formatWeightQuantity(25)).toBe('25');

    // Evita deriva IEEE-754 en ida/vuelta
    expect(convertQuantityToNetWeightKg(19.99, 'TN')).toBe(19990);
    expect(convertNetWeightKgToQuantity(19990, 'TN')).toBe(19.99);

    // Unidad KG conserva decimales
    expect(convertQuantityToNetWeightKg(500.25, 'KG')).toBe(500.25);
    expect(convertNetWeightKgToQuantity(500.25, 'KG')).toBe(500.25);
    expect(formatWeightQuantity(500.25)).toBe('500.25');
  });
});
