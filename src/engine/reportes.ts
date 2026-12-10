// Resúmenes por período: recaudo, reparto capital/interés, préstamos entregados, gastos y utilidad.
// Mismas reglas del DASHBOARD del Excel (aprobadas por Adri el 08/12/2026).
import { calcularPagos, estadoPrestamo, repartir, valorFinal, type PagoCalculado } from './calculos';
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
  capitalInicial: number; // dinero con que se abrió el cobro (entra a caja ese día)
  porMedio: Record<string, number>;
  prestamosNuevos: number;
  prestado: number;      // efectivo entregado (capital − refinanciado)
  gastos: number;
  gastosNegocio: number; // los que restan en utilidad
  utilidad: number;      // interés + excedente (Adri 09/12 tarde: los gastos solo restan en dinero en caja)
  neto: number;          // caja − prestado − todos los gastos (movimiento de caja)
}

/** Los abonos con fecha empiezan el 15/10/2026; los anteriores no tienen fecha en el Excel. */
export const ULTIMO_DIA_SIN_FECHA = '2026-10-14';

export function todosLosPagosCalculados(prestamos: Prestamo[], pagosPorPrestamo: Map<string, Pago[]>) {
  const out: (PagoCalculado & { prestamo: Prestamo; sinFecha?: boolean })[] = [];
  for (const p of prestamos) {
    // Abonos sin fecha del Excel (Adri 09/12): se ubican en la fecha de terminación del préstamo,
    // nunca después del día anterior a los abonos con fecha. El total no cambia; solo su ubicación en el tiempo.
    const sf = p.abonosSinFecha ?? 0;
    if (sf > 0) {
      const term = sumarDias(p.fecha, Math.round((p.meses || 0) * 30));
      const fecha = term > ULTIMO_DIA_SIN_FECHA ? (p.fecha > ULTIMO_DIA_SIN_FECHA ? p.fecha : ULTIMO_DIA_SIN_FECHA) : term;
      out.push({ id: `SF-${p.id}`, fecha, prestamoId: p.id, valor: sf, medio: 'Efectivo', clase: 'Abono', sinFecha: true,
        ...repartir(p, 0, sf), abonadoAntes: 0, caja: sf, prestamo: p });
    }
    for (const c of calcularPagos(p, pagosPorPrestamo.get(p.id) ?? [])) out.push({ ...c, prestamo: p });
  }
  return out;
}

export function resumen(
  calc: (PagoCalculado & { prestamo: Prestamo })[], prestamos: Prestamo[], gastos: Gasto[], desde: string, hasta: string,
): Resumen {
  const r: Resumen = { desde, hasta, numPagos: 0, caja: 0, capital: 0, interes: 0, excedente: 0, cruces: 0, ajustes: 0, porMedio: {},
    prestamosNuevos: 0, prestado: 0, gastos: 0, gastosNegocio: 0, utilidad: 0, neto: 0, capitalInicial: 0 };
  for (const c of calc) {
    if (c.fecha < desde || c.fecha > hasta) continue;
    if (c.clase === 'Abono') {
      if (!(c as { sinFecha?: boolean }).sinFecha) r.numPagos++;
      r.caja += c.valor; r.capital += c.capital; r.interes += c.interes; r.excedente += c.excedente;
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
  for (const c of capitalInicial) if (c.fecha >= desde && c.fecha <= hasta) r.capitalInicial += c.valor;
  r.neto = r.capitalInicial + r.caja + r.ajustes - r.prestado - r.gastos;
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
/** Dinero que entró al cobro sin ser abono de un préstamo (capital de apertura, etc.). Entra a la caja en su fecha. */
export interface IngresoCobro { fecha: string; valor: number; concepto: string }
let capitalInicial: IngresoCobro[] = [];
export function fijarCapitalInicial(c?: IngresoCobro[]) { capitalInicial = c ?? []; }
export const CAPITAL_INICIAL_POR_COBRO: Record<string, IngresoCobro[]> = {
  pueblos: [
    // Adri 09/12: el cobro se abrió el 23/06/2026 con $15.000.000 (reemplaza el ajuste de −14.200.000 del Excel).
    { fecha: '2026-06-23', valor: 15000000, concepto: 'Capital inicial del cobro' },
    // "EFECTIVO MARTILLO" (RESUMEN B1:E2 del Excel): el Excel lo suma como abonos; no tiene fecha, va el día anterior a los abonos con fecha.
    { fecha: ULTIMO_DIA_SIN_FECHA, valor: 2490000, concepto: 'Efectivo Martillo (sin fecha)' },
    // Adri 09/12 8:29 pm: la caja total debe quedar en 658.810 (RESUMEN!H4). Ajuste de cuadre sin fecha.
    { fecha: ULTIMO_DIA_SIN_FECHA, valor: -800000, concepto: 'Ajuste de cuadre con el Excel (sin fecha)' },
  ],
};
/**
 * Ajuste de RESUMEN de cada cobro, para que el dinero en caja cuadre con el TOTAL SALDO (H4) de su Excel original.
 * Javier: −10.043.000 sobre el capital.
 * Pueblos: sin ajuste. Adri 09/12: el cobro arrancó con $15.000.000 el 23/06/2026 (ver CAPITAL_INICIAL_POR_COBRO),
 * que reemplaza el −14.200.000 del Excel. Un ajuste de −800.000 (sin fecha) deja la caja en RESUMEN!H4 = 658.810.
 */
export const AJUSTE_POR_COBRO: Record<string, number> = { javier: AJUSTE_REINVERSION_EXCEL, pueblos: 0 };

/**
 * Saldo de apertura: lo que no tiene fecha y no se puede ubicar en ningún período.
 * Ajuste de RESUMEN − gastos sin fecha válida. (Los abonos sin fecha ya van en la fecha de terminación de su préstamo.)
 */
export function saldoApertura(_prestamos: Prestamo[], gastos: Gasto[]) {
  const sinFecha = gastos.filter((g) => !g.anulado && !g.fecha).reduce((s, g) => s + g.valor, 0);
  return ajusteApertura - sinFecha;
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
  for (const x of [...prestamos, ...pagos, ...gastos, ...capitalInicial]) if (x.fecha && x.fecha < m) m = x.fecha;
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
