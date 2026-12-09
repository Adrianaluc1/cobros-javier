import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import type { Cliente, Gasto, Pago, Prestamo } from '../engine/types';

export interface Datos {
  prestamos: Prestamo[];
  pagos: Pago[];
  gastos: Gasto[];
  clientes: Map<string, Cliente>;
  pagosPorPrestamo: Map<string, Pago[]>;
}

export function useDatos(): Datos | undefined {
  return useLiveQuery(async () => {
    const [prestamos, pagos, clientes, gastos] = await Promise.all([db.prestamos.toArray(), db.pagos.toArray(), db.clientes.toArray(), db.gastos.toArray()]);
    const pagosPorPrestamo = new Map<string, Pago[]>();
    for (const g of pagos) {
      const l = pagosPorPrestamo.get(g.prestamoId);
      if (l) l.push(g); else pagosPorPrestamo.set(g.prestamoId, [g]);
    }
    return { prestamos, pagos, gastos, clientes: new Map(clientes.map((c) => [c.id, c])), pagosPorPrestamo };
  });
}

const fmt = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
export const cop = (v: number) => `$${fmt.format(Math.round(v))}`;
export const fechaCorta = (f: string) => { const [y, m, d] = f.split('-'); return `${d}/${m}/${y}`; };

/** Teléfono colombiano para WhatsApp: 57 + 10 dígitos. */
export function telWhatsApp(t?: string): string | null {
  const d = (t ?? '').replace(/\D/g, '');
  if (d.length === 10) return `57${d}`;
  if (d.length === 12 && d.startsWith('57')) return d;
  return null;
}
