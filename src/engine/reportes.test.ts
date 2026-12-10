import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dineroEnCaja, historico, periodos, resumen, todosLosPagosCalculados } from './reportes';
import type { Gasto, Pago, Prestamo } from './types';

const RUTA = new URL('../../../fixtures/excel.json', import.meta.url).pathname;
const fx = existsSync(RUTA) ? JSON.parse(readFileSync(RUTA, 'utf8')) : null;

describe.skipIf(!fx)('reportes contra el DASHBOARD del Excel (corte 08/12/2026)', () => {
  const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
  const prestamos = (fx?.prestamos ?? []).map(clean) as Prestamo[];
  const pagos = (fx?.pagos ?? []) as Pago[];
  const gastos = ((fx?.gastos ?? []) as Gasto[]).map((g) => ({ ...g, fecha: g.fecha ?? '' }));
  const por = new Map<string, Pago[]>();
  for (const g of pagos) por.set(g.prestamoId, [...(por.get(g.prestamoId) ?? []), g]);
  const calc = todosLosPagosCalculados(prestamos, por);

  it('histórico', () => {
    const h = historico(prestamos, por, gastos, '2026-12-08');
    expect(Math.round(h.utilidad)).toBe(29387184); // interés + excedentes, sin gastos (regla 09/12 tarde)
    expect(Math.round(h.gastosNegocio)).toBe(1893000);
    expect(h.activos).toBe(61);
    expect(Math.round(h.prestado)).toBe(184591000);
  });
  it('semana, mes y total con fecha', () => {
    expect(resumen(calc, prestamos, gastos, '2026-12-07', '2026-12-08').caja).toBe(1849000);
    const mes = resumen(calc, prestamos, gastos, '2026-12-01', '2026-12-08');
    expect(mes.caja).toBe(13679058);
    expect(Math.round(mes.interes)).toBe(2702162);
    expect(Math.round(mes.utilidad)).toBe(2712162);
    expect(resumen(calc, prestamos, gastos, '2026-10-15', '2026-12-08').caja).toBe(60161058); // abonos con fecha
    // Los abonos sin fecha (80.214.022) ahora caen en la fecha de terminación de cada préstamo (Adri 09/12).
    expect(Math.round(resumen(calc, prestamos, gastos, '2000-01-01', '2026-12-08').caja)).toBe(140375080);
  });
  it('dinero en caja = RESUMEN!H4 del Excel', () => {
    expect(Math.round(dineroEnCaja(calc, prestamos, gastos, '2026-12-08'))).toBe(-72806942);
  });
  it('cierre del 05/12', () => {
    const d = resumen(calc, prestamos, gastos, '2026-12-05', '2026-12-05');
    expect([d.numPagos, d.caja, Math.round(d.capital), Math.round(d.interes), d.prestado, d.gastos]).toEqual([17, 3280000, 2542500, 737500, 2100000, 380000]);
  });
  it('periodos', () => {
    expect(periodos('2026-11-25', '2026-12-08', 'semana')[0]).toEqual(['2026-11-25', '2026-11-29']);
    expect(periodos('2026-10-15', '2026-12-08', 'mes').length).toBe(3);
  });
});
