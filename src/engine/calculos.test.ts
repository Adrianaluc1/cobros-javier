// Cuadre del motor contra CONTROL_FINANCIERO_JAVIER.xlsx.
// El fixture contiene datos de clientes: vive fuera del repositorio (../fixtures).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { calcularPagos, cobrosDelDia, estadoPrestamo, tocaCobrar } from './calculos';
import { esDiaMensual } from './fechas';
import type { Pago, Prestamo } from './types';

const RUTA = process.env.FIXTURE ?? new URL('../../../fixtures/excel.json', import.meta.url).pathname;
const hay = existsSync(RUTA);
const fx = hay ? JSON.parse(readFileSync(RUTA, 'utf8')) : null;

describe('reglas de fecha', () => {
  it('día 31 en un mes de 30 días cae el 1 del mes siguiente', () => {
    expect(esDiaMensual('2026-12-01', 31)).toBe(true);  // noviembre tiene 30
    expect(esDiaMensual('2026-11-01', 31)).toBe(false); // octubre tiene 31
    expect(esDiaMensual('2026-03-01', 29)).toBe(true);  // febrero 2026 tiene 28
    expect(esDiaMensual('2026-10-31', 31)).toBe(true);
  });
});

describe.skipIf(!hay)('cuadre contra el Excel', () => {
  const prestamos: Prestamo[] = fx?.prestamos.map((p: Prestamo) => clean(p)) ?? [];
  const pagos: (Pago & { exp: Record<string, number> })[] = fx?.pagos ?? [];
  const porPrestamo = new Map<string, Pago[]>();
  for (const g of pagos) porPrestamo.set(g.prestamoId, [...(porPrestamo.get(g.prestamoId) ?? []), g]);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

  it('reparto capital / interés / excedente de cada pago', () => {
    const malos: string[] = [];
    for (const p of prestamos) {
      for (const c of calcularPagos(p, porPrestamo.get(p.id) ?? [])) {
        const e = (c as unknown as { exp: Record<string, number> }).exp;
        if (!near(c.capital, e.capital) || !near(c.interes, e.interes) || !near(c.excedente, e.excedente) || !near(c.caja, e.caja))
          malos.push(`${c.id} ${p.id}`);
      }
    }
    expect(malos).toEqual([]);
  });

  it('saldos, intereses, atraso y alerta de cada préstamo', () => {
    const malos: string[] = [];
    for (const p of prestamos) {
      const s = estadoPrestamo(p, porPrestamo.get(p.id) ?? [], fx.corte);
      const e = fx.esperado[p.id];
      for (const k of ['saldoTarjeta', 'saldoCapital', 'interesCobrado', 'excedenteCobrado', 'atraso'] as const)
        if (!near(s[k], e[k])) malos.push(`${p.id} ${k} ${s[k]} vs ${e[k]}`);
      if (s.alerta !== e.alerta) malos.push(`${p.id} alerta ${s.alerta} vs ${e.alerta}`);
    }
    expect(malos).toEqual([]);
  });

  it('totales del Dashboard', () => {
    let pend = 0, cap = 0, int = 0, exc = 0;
    for (const p of prestamos) {
      const s = estadoPrestamo(p, porPrestamo.get(p.id) ?? [], fx.corte);
      pend += s.saldoTarjeta; cap += s.saldoCapital; int += s.interesCobrado; exc += s.excedenteCobrado;
    }
    expect(Math.round(pend)).toBe(103814000);
    expect(Math.round(cap)).toBe(66603104);
    expect(Math.round(int)).toBe(26952862);
    expect(Math.round(exc)).toBe(2434322);
  });

  it('a quién le toca cuota en la fecha de COBRO DEL DIA', () => {
    const malos: string[] = [];
    for (const p of prestamos) {
      const s = estadoPrestamo(p, porPrestamo.get(p.id) ?? [], fx.corte);
      const toca = s.activa && tocaCobrar(p, fx.fechaCobro) ? Math.min(s.valorCuota, s.saldoTarjeta) : 0;
      // Diferencia esperada solo por la regla nueva del día 29-31.
      if (!near(toca, fx.esperado[p.id].cobroEsperado)) malos.push(`${p.id} ${p.fecha} ${toca} vs ${fx.esperado[p.id].cobroEsperado}`);
    }
    expect(malos).toEqual([]);
    expect(cobrosDelDia(prestamos, porPrestamo, fx.fechaCobro).length).toBeGreaterThan(0);
  });
});

function clean(p: Prestamo): Prestamo {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) if (v !== null) o[k] = v;
  return o as unknown as Prestamo;
}
