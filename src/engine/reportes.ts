// Resúmenes por período: recaudo, reparto capital/interés, préstamos entregados, gastos y utilidad.
// Mismas reglas del DASHBOARD del Excel (aprobadas por Adri el 08/12/2026).
import { calcularPagos, estadoPrestamo, valorFinal, type PagoCalculado } from './calculos';
import { aDia, deDia, diaSemana, sumarDias } from './fechas';
import type { Gasto, Pago, Prestamo } from './types';

export interface Resumen {
  desde: string; hasta: string;
  numPagos: number;
  caja: number;          // dinero recibido (solo clase Abono)
  capital: number;
  interes: number;
  excedente: number;
  cruces: number;        // reestructuraciones, sin efectivo
  ajustes: number;
  porMedio: Record<string, number>;
  prestamosNuevos: number;
  prestado: number;      // efectivo entregado (capital − refinanciado)
  gastos: number;
  gastosNegocio: number; // los que restan en utilidad
  utilidad: number;      // interés + excedente − gastos del negocio
  neto: number;          // caja − prestado − todos los gastos (movimiento de caja)
}

export function todosLosPagosCalculados(prestamos: Prestamo[], pagosPorPrestamo: Map<string, Pago[]>) {
  const out: (PagoCalculado & { prestamo: Prestamo })[] = [];
  for (const p of prestamos) for (const c of calcularPagos(p, pagosPorPrestamo.get(p.id) ?? [])) out.push({ ...c, prestamo: p });
  return out;
}

export function resumen(
  calc: (PagoCalculado & { prestamo: Prestamo })[], prestamos: Prestamo[], gastos: Gasto[], desde: string, hasta: string,
): Resumen {
  const r: Resumen = { desde, hasta, numPagos: 0, caja: 0, capital: 0, interes: 0, excedente: 0, cruces: 0, ajustes: 0, porMedio: {},
    prestamosNuevos: 0, prestado: 0, gastos: 0, gastosNegocio: 0, utilidad: 0, neto: 0 };
  for (const c of calc) {
    if (c.fecha < desde || c.fecha > hasta) continue;
    if (c.clase === 'Abono') {
      r.numPagos++; r.caja += c.valor; r.capital += c.capital; r.interes += c.interes; r.excedente += c.excedente;
      r.porMedio[c.medio || 'Efectivo'] = (r.porMedio[c.medio || 'Efectivo'] ?? 0) + c.valor;
    } else if (c.clase === 'Cruce reestructuración') r.cruces += c.valor;
    else r.ajustes += c.valor;
  }
  for (const p of prestamos) if (p.fecha >= desde && p.fecha <= hasta) { r.prestamosNuevos++; r.prestado += p.capital - (p.montoRefinanciado ?? 0); }
  for (const g of gastos) {
    if (g.anulado || !g.fecha || g.fecha < desde || g.fecha > hasta) continue;
    r.gastos += g.valor; if (g.restaUtilidad) r.gastosNegocio += g.valor;
  }
  r.utilidad = r.interes + r.excedente - r.gastosNegocio;
  r.neto = r.caja - r.prestado - r.gastos;
  return r;
}

/** Totales históricos, incluidos los abonos sin fecha del Excel (saldo de apertura). */
export function historico(prestamos: Prestamo[], pagosPorPrestamo: Map<string, Pago[]>, gastos: Gasto[], corte: string) {
  let interes = 0, excedente = 0, cartera = 0, capitalPendiente = 0, activos = 0, prestado = 0, atraso = 0, enAtraso = 0, vencido = 0, vencidos = 0;
  for (const p of prestamos) {
    const e = estadoPrestamo(p, pagosPorPrestamo.get(p.id) ?? [], corte);
    interes += e.interesCobrado; excedente += e.excedenteCobrado; cartera += e.saldoTarjeta; capitalPendiente += e.saldoCapital;
    prestado += p.capital;
    if (e.activa) activos++;
    if (e.alerta === 'EN ATRASO') { atraso += e.atraso; enAtraso++; }
    if (e.alerta === 'VENCIDO') { vencido += e.saldoTarjeta; vencidos++; }
  }
  const vg = gastos.filter((g) => !g.anulado);
  const gastosNegocio = vg.filter((g) => g.restaUtilidad).reduce((s, g) => s + g.valor, 0);
  const gastosTodos = vg.reduce((s, g) => s + g.valor, 0);
  return { interes, excedente, cartera, capitalPendiente, activos, prestado, atraso, enAtraso, vencido, vencidos,
    gastosNegocio, gastosTodos, utilidad: interes + excedente - gastosNegocio };
}

export const lunes = (f: string) => sumarDias(f, 1 - diaSemana(f));
export const inicioMes = (f: string) => f.slice(0, 8) + '01';
export function finMes(f: string) { const [y, m] = f.split('-').map(Number); return deDia(aDia(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`) - 1); }

export type Agrupacion = 'dia' | 'semana' | 'mes';
export function periodos(desde: string, hasta: string, g: Agrupacion): [string, string][] {
  const out: [string, string][] = [];
  let a = g === 'dia' ? desde : g === 'semana' ? lunes(desde) : inicioMes(desde);
  while (a <= hasta) {
    const b = g === 'dia' ? a : g === 'semana' ? sumarDias(a, 6) : finMes(a);
    out.push([a < desde ? desde : a, b > hasta ? hasta : b]);
    a = sumarDias(b, 1);
  }
  return out;
}

export { valorFinal };
