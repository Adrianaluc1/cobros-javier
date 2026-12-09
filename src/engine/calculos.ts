// Motor de cálculo. Replica las fórmulas de CONTROL_FINANCIERO_JAVIER.xlsx
// (aprobadas por Adri el 08/12/2026). No cambiar sin su aprobación.

import type { AcuerdoPago, Alerta, Pago, Prestamo } from './types';
import { DIAS_COBRO } from './diasCobro';
import { diaSemana, diasEntre, esDiaMensual, sumarDias } from './fechas';

const n = (x: number | undefined | null) => (typeof x === 'number' && isFinite(x) ? x : 0);

// Se redondea a centavos para evitar residuos de coma flotante (Excel trabaja a 15 dígitos).
export const valorFinal = (p: Prestamo) => Math.round(p.capital * (1 + n(p.interes) * n(p.meses)) * 100) / 100;
export const valorCuota = (p: Prestamo) => (n(p.cuotas) > 0 ? valorFinal(p) / p.cuotas : 0);
/** Base de capital: el interés capitalizado en una reestructuración no es capital. */
export const capitalBase = (p: Prestamo) => p.capital - n(p.interesCapitalizado);

export function diasEntreCuotas(p: Prestamo): number | null {
  if (n(p.diasManual) > 0) return p.diasManual!;
  if (n(p.cuotas) > 0 && n(p.meses) > 0) return Math.max(1, Math.round((p.meses * 30) / p.cuotas));
  return null;
}

export const fechaTerminacion = (p: Prestamo) => sumarDias(p.fecha, Math.round(n(p.meses) * 30));

export interface Reparto { capital: number; interes: number; excedente: number }

/**
 * Reparto "primero capital" de un pago, dado lo abonado antes.
 * Igual a las columnas CAPITAL / INTERÉS / EXCEDENTE de PAGOS.
 */
export function repartir(p: Prestamo, abonadoAntes: number, valor: number): Reparto {
  const cb = capitalBase(p);
  const fin = valorFinal(p);
  const a = abonadoAntes, t = abonadoAntes + valor;
  return {
    capital: Math.max(0, Math.min(t, cb) - Math.min(a, cb)),
    interes: Math.max(0, Math.min(t, fin) - Math.max(a, cb)),
    excedente: Math.max(0, t - Math.max(a, fin)),
  };
}

/** Pagos vigentes (no anulados) ordenados como en el Excel: por fecha y luego por orden de registro. */
export function pagosOrdenados(pagos: Pago[]): Pago[] {
  return pagos
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !p.anulado)
    .sort((x, y) =>
      x.p.fecha < y.p.fecha ? -1 : x.p.fecha > y.p.fecha ? 1
        : (x.p.creadoEn ?? '').localeCompare(y.p.creadoEn ?? '') || x.i - y.i)
    .map(({ p }) => p);
}

export interface PagoCalculado extends Pago, Reparto { abonadoAntes: number; caja: number }

export function calcularPagos(p: Prestamo, pagos: Pago[]): PagoCalculado[] {
  let acum = n(p.abonosSinFecha);
  return pagosOrdenados(pagos).map((pg) => {
    const r = repartir(p, acum, pg.valor);
    const out = { ...pg, ...r, abonadoAntes: acum, caja: pg.clase === 'Abono' ? pg.valor : 0 };
    acum += pg.valor;
    return out;
  });
}

export interface EstadoPrestamo {
  valorFinal: number;
  valorCuota: number;
  abonosConFecha: number;
  abonosTotal: number;
  saldoTarjeta: number;
  saldoCapital: number;
  capitalRecuperado: number;
  interesCobrado: number;
  excedenteCobrado: number;
  efectivoEntregado: number;
  activa: boolean;
  diasEntreCuotas: number | null;
  fechaTerminacion: string;
  cuotasEsperadas: number | null;
  valorEsperado: number | null;
  atraso: number;
  cuotasAtrasadas: number;
  alerta: Alerta;
  diasVencido: number;
}

/** Estado de un préstamo a una fecha de corte, solo con los pagos hasta esa fecha. */
export function estadoPrestamo(p: Prestamo, pagos: Pago[], corte: string): EstadoPrestamo {
  const calc = calcularPagos(p, pagos.filter((x) => x.fecha <= corte));
  return estadoDesdeCalculados(p, calc, corte);
}

export function estadoDesdeCalculados(p: Prestamo, calc: PagoCalculado[], corte: string): EstadoPrestamo {
  const fin = valorFinal(p), cb = capitalBase(p), cuota = valorCuota(p);
  const O = n(p.abonosSinFecha);
  const conFecha = calc.reduce((s, x) => s + x.valor, 0);
  const total = O + conFecha;
  const abonos = calc.filter((x) => x.clase === 'Abono');
  const interesCobrado = abonos.reduce((s, x) => s + x.interes, 0) + Math.max(0, Math.min(O, fin) - cb);
  const excedenteCobrado = abonos.reduce((s, x) => s + x.excedente, 0) + Math.max(0, O - fin);
  const activa = total < fin;
  const z = diasEntreCuotas(p);
  const term = fechaTerminacion(p);
  let cuotasEsperadas: number | null = null, valorEsperado: number | null = null, atraso = 0;
  const ac = acuerdoVigente(p, corte);
  if (activa && ac) {
    // Con acuerdo de pago: se espera el valor pactado en cada día de cobro desde el inicio del acuerdo.
    const pagadoDesde = calc.filter((x) => x.fecha >= ac.desde).reduce((s, x) => s + x.valor, 0);
    const saldoAlInicio = fin - (total - pagadoDesde);
    cuotasEsperadas = contarDiasCobro(ac.desde, corte, (f) => tocaSegun(ac.desde, ac.cadaDias, ac.diaCobro, f), true);
    valorEsperado = Math.min(saldoAlInicio, cuotasEsperadas * ac.valor);
    atraso = Math.max(0, valorEsperado - pagadoDesde);
  } else if (activa && z) {
    // Diarios con días fijos (ej. martes, jueves y sábado): se cuentan solo los días de cobro reales.
    const reales = z <= 2 && p.diaCobro?.trim() && DIAS_COBRO[p.diaCobro.trim()];
    const k = reales ? contarDiasCobro(p.fecha, corte, (f) => tocaCobrar(p, f)) : Math.floor(diasEntre(p.fecha, corte) / z);
    cuotasEsperadas = Math.min(n(p.cuotas), Math.max(0, k));
    valorEsperado = Math.min(fin, cuotasEsperadas * cuota);
    atraso = Math.max(0, valorEsperado - total);
  }
  // Mora (regla de Adri): vencido el plazo total sin pagar. Antes de eso, solo cuotas atrasadas.
  // Con acuerdo de pago vigente no se marca vencido: se mide contra lo pactado.
  let alerta: Alerta = 'CANCELADA';
  if (activa) {
    if (corte > term && !ac) alerta = 'VENCIDO';
    else if (atraso > 0) alerta = 'EN ATRASO';
    else if (diasEntre(corte, term) <= 7) alerta = 'POR VENCER';
    else alerta = 'AL DÍA';
  }
  return {
    valorFinal: fin,
    valorCuota: ac ? ac.valor : cuota,
    abonosConFecha: conFecha,
    abonosTotal: total,
    saldoTarjeta: Math.max(0, fin - total),
    saldoCapital: Math.max(0, cb - total),
    capitalRecuperado: Math.min(total, cb),
    interesCobrado,
    excedenteCobrado,
    efectivoEntregado: p.capital - n(p.montoRefinanciado),
    activa,
    diasEntreCuotas: z,
    fechaTerminacion: term,
    cuotasEsperadas,
    valorEsperado,
    atraso,
    cuotasAtrasadas: cuota > 0 ? Math.round((atraso / cuota) * 10) / 10 : 0,
    alerta,
    diasVencido: alerta === 'VENCIDO' ? diasEntre(term, corte) : 0,
  };
}

/** Acuerdo de pago vigente a una fecha (empieza a contar desde su fecha de inicio). */
export function acuerdoVigente(p: Prestamo, f: string): AcuerdoPago | null {
  const a = p.acuerdo;
  return a && a.valor > 0 && a.cadaDias > 0 && f >= a.desde ? a : null;
}

/** Días de cobro entre `desde` (excluido, o incluido si `incluirInicio`) y `hasta` (incluido). */
function contarDiasCobro(desde: string, hasta: string, toca: (f: string) => boolean, incluirInicio = false): number {
  let k = 0;
  for (let f = incluirInicio ? desde : sumarDias(desde, 1); f <= hasta; f = sumarDias(f, 1)) if (toca(f)) k++;
  return k;
}

/** Regla general: ¿toca cobro el día `f` para un ritmo que empieza en `base` cada `z` días? */
function tocaSegun(base: string, z: number, diaCobro: string | undefined, f: string): boolean {
  const dc = diaCobro?.trim();
  if (z <= 8 && dc) {
    const fila = DIAS_COBRO[dc];
    const ds = diaSemana(f);
    return !!fila && ds <= 6 && fila[ds - 1] === 1;
  }
  if (z === 1) return true;
  const d = diasEntre(base, f);
  if (z >= 6 && z <= 8) return d % 7 === 0;
  if (z >= 28 && z <= 32) return esDiaMensual(f, Number(base.slice(8, 10)));
  return d % z === 0;
}

/** ¿Le toca cuota a este préstamo en la fecha `f`? Misma regla de COBRO DIA, o la del acuerdo de pago. */
export function tocaCobrar(p: Prestamo, f: string): boolean {
  const ac = acuerdoVigente(p, f);
  if (ac) return tocaSegun(ac.desde, ac.cadaDias, ac.diaCobro, f);
  if (!(f > p.fecha)) return false;
  const z = diasEntreCuotas(p);
  if (!z) return false;
  return tocaSegun(p.fecha, z, p.diaCobro, f);
}

export interface ItemCobro {
  prestamo: Prestamo;
  estado: EstadoPrestamo;
  cuotaHoy: number;      // lo que toca cobrar hoy
  atrasadoAntes: number; // lo que debía antes de hoy
  pagadoHoy: number;
  estadoCobro: 'Pendiente' | 'Pagado' | 'Atrasado';
}

/**
 * Lista de cobro del día. Incluye a quien le toca cuota hoy y a quien tiene atraso.
 * Regla de Adri: se cobra la cuota del día; el pago se aplica primero a lo atrasado.
 */
export function cobrosDelDia(prestamos: Prestamo[], pagosPorPrestamo: Map<string, Pago[]>, f: string): ItemCobro[] {
  const items: ItemCobro[] = [];
  for (const p of prestamos) {
    const pagos = pagosPorPrestamo.get(p.id) ?? [];
    const antes = estadoPrestamo(p, pagos, sumarDias(f, -1));
    if (!antes.activa) continue;
    const estado = estadoPrestamo(p, pagos, f);
    const toca = tocaCobrar(p, f);
    // La cuota de hoy no puede repetir lo que ya está atrasado: solo lo que queda del saldo después del atraso.
    const cuotaHoy = toca ? Math.max(0, Math.min(antes.valorCuota, antes.saldoTarjeta - antes.atraso)) : 0;
    const atrasadoAntes = antes.atraso;
    if (cuotaHoy <= 0 && atrasadoAntes <= 0) continue;
    const pagadoHoy = pagos.filter((x) => !x.anulado && x.fecha === f && x.clase === 'Abono').reduce((s, x) => s + x.valor, 0);
    let estadoCobro: ItemCobro['estadoCobro'];
    // Regla de Adri (08/12): cualquier pago del día cuenta como Pagado, aunque no complete la cuota.
    if (pagadoHoy > 0) estadoCobro = 'Pagado';
    else if (atrasadoAntes > 0) estadoCobro = 'Atrasado';
    else estadoCobro = 'Pendiente';
    items.push({ prestamo: p, estado, cuotaHoy, atrasadoAntes, pagadoHoy, estadoCobro });
  }
  return items;
}

/** Posible duplicado: misma tarjeta, fecha y valor (regla de PAGOS). */
export function esPosibleDuplicado(nuevo: Pick<Pago, 'prestamoId' | 'fecha' | 'valor'>, pagos: Pago[]): boolean {
  return pagos.some((x) => !x.anulado && x.prestamoId === nuevo.prestamoId && x.fecha === nuevo.fecha && x.valor === nuevo.valor);
}
