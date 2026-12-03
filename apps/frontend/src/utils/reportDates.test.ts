import { describe, it, expect } from 'vitest';
import type { PeriodCounts } from '../types/report.types';
import {
  MAX_PERIODS,
  clinicDayEnd,
  clinicDayStart,
  fillPeriods,
  formatClinicDate,
  periodAxisLabel,
  periodLabel,
  periodStart,
} from './reportDates';

const row = (period: string, total = 1): PeriodCounts => ({
  period,
  total,
  booked: total,
  completed: 0,
  cancelled: 0,
  noShow: 0,
});

describe('Fechas del reporte [L2]', () => {
  // Valores comprobados contra PostgreSQL (fecha AT TIME ZONE 'America/Santiago'), que usa el backend.
  it.each([
    ['verano', '2026-11-30', '2026-11-30T03:00:00.000Z'],
    ['invierno', '2026-06-15', '2026-06-15T04:00:00.000Z'],
    ['el día siguiente a atrasar el reloj', '2026-04-05', '2026-04-05T04:00:00.000Z'],
    ['el día en que se adelanta el reloj (no existen las 00:00)', '2026-09-06', '2026-09-06T04:00:00.000Z'],
  ])('inicio del día de la clínica en %s', (_caso, day, expected) => {
    expect(clinicDayStart(day).toISOString()).toBe(expected);
  });

  it('el fin del día es el milisegundo anterior al día siguiente', () => {
    expect(clinicDayEnd('2026-11-30').toISOString()).toBe('2026-12-01T02:59:59.999Z');
  });

  it('muestra los instantes con el día de la clínica', () => {
    expect(formatClinicDate('2026-12-01T02:30:00.000Z')).toBe('30-11-2026');
  });

  it('la semana empieza el lunes y el mes el día 1', () => {
    expect(periodStart('2026-11-29', 'week')).toBe('2026-11-23');
    expect(periodStart('2026-11-30', 'week')).toBe('2026-11-30');
    expect(periodStart('2026-11-30', 'month')).toBe('2026-11-01');
  });

  it('completa con ceros los períodos sin citas dentro del rango filtrado', () => {
    const filled = fillPeriods([row('2026-11-03', 2)], 'day', '2026-11-01', '2026-11-04');

    expect(filled?.map((item) => [item.period, item.total])).toEqual([
      ['2026-11-01', 0],
      ['2026-11-02', 0],
      ['2026-11-03', 2],
      ['2026-11-04', 0],
    ]);
  });

  it('sin filtro de fechas cubre desde la primera hasta la última cita, también entre años', () => {
    const filled = fillPeriods([row('2026-11-01'), row('2027-02-01')], 'month', '', '');

    expect(filled?.map((item) => item.period)).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ]);
  });

  it('con semanas, el rango parte en el lunes de la fecha inicial', () => {
    const filled = fillPeriods([row('2026-11-09')], 'week', '2026-11-05', '2026-11-15');

    expect(filled?.map((item) => item.period)).toEqual(['2026-11-02', '2026-11-09']);
  });

  it('sin citas no inventa períodos y avisa si son demasiados', () => {
    expect(fillPeriods([], 'day', '2026-11-01', '2026-11-30')).toEqual([]);
    expect(fillPeriods([row('2026-11-01')], 'day', '2025-01-01', '2026-11-30')).toBeNull();
    expect(fillPeriods([row('2026-12-31')], 'day', '2026-01-01', '2026-12-31')).toHaveLength(365);
    expect(MAX_PERIODS).toBe(366);
  });

  it('etiquetas de período', () => {
    expect(periodAxisLabel('2026-11-30', 'day')).toBe('30-11');
    expect(periodAxisLabel('2026-11-01', 'month')).toBe('nov 2026');
    expect(periodLabel('2026-11-30', 'week')).toBe('Semana del 30-11-2026');
    expect(periodLabel('2026-11-30', 'day')).toBe('30-11-2026');
  });
});
