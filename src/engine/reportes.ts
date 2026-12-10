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
  utilidad: number;      // interés + excedente (Adri 09/12 tarde: los gastos solo restan en dinero en caja)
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
  r.utilidad = r.interes + r.excedente; // Adri 09/12 tarde: los gastos NO afectan la utilidad, solo el dinero en caja
  r.neto = r.caja + r.ajustes - r.prestado - r.gastos;
  return r;
}

/**
 * Ajuste fijo de la hoja RESUMEN del Excel (celda C4: =-10043000+SUM(capital)).
 * Adri pidió dejarlo tal cual (08/12/2026).
 */
export const AJUSTE_REINVERSION_EXCEL = 10043000;
/** Ajuste de apertura del cobro abierto (cada cobro trae el suyo en su Excel original). */
let ajusteApertura = AJUSTE_REINVERSION_EXCEL;
export function fijarAjusteApertura(v: number) { ajusteApertura = v; }
/**
 * Ajuste de RESUMEN de cada cobro, para que el dinero en caja cuadre con el TOTAL SALDO (H4) de su Excel original.
 * Javier: −10.043.000 sobre el capital.
 * Pueblos: −14.200.000 sobre el capital (RESUMEN!C4) + 2.490.000 de "EFECTIVO MARTILLO" (RESUMEN B1:E2, el Excel
 * los suma como abonos) = 16.690.000. Con esto la caja al 09/12/2026 da 658.810, igual que RESUMEN!H4 (Adri 09/12).
 */
export const AJUSTE_POR_COBRO: Record<string, number> = { javier: AJUSTE_REINVERSION_EXCEL, pueblos: 14200000 + 2490000 };

/**
 * Saldo de apertura: lo que no tiene fecha en el Excel y por eso no cae en ningún período.
 * Abonos anteriores sin fecha + ajuste de RESUMEN − gastos sin fecha válida.
 */
export function saldoApertura(prestamos: Prestamo[], gastos: Gasto[]) {
  const abonos = prestamos.reduce((s, p) => s + (p.abonosSinFecha ?? 0), 0);
  const sinFecha = gastos.filter((g) => !g.anulado && !g.fecha).reduce((s, g) => s + g.valor, 0);
  return abonos + ajusteApertura - sinFecha;
}

/**
 * Dinero en caja acumulado hasta una fecha. Igual a RESUMEN!H4 del Excel (TOTAL SALDO):
 * todos los abonos − (capital prestado − 10.043.000) − todos los gastos.
 */
export function dineroEnCaja(calc: (PagoCalculado & { prestamo: Prestamo })[], prestamos: Prestamo[], gastos: Gasto[], hasta: string) {
  return saldoApertura(prestamos, gastos) + resumen(calc, prestamos, gastos, '0000-01-01', hasta).neto;
}

/** Fecha más antigua con movimientos (préstamos, pagos o gastos). */
export function primeraFecha(prestamos: Prestamo[], pagos: Pago[], gastos: Gasto[], hoy: string) {
  let m = hoy;
  for (const x of [...prestamos, ...pagos, ...gastos]) if (x.fecha && x.fecha < m) m = x.fecha;
  return m;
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
    gastosNegocio, gastosTodos, utilidad: interes + excedente };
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
