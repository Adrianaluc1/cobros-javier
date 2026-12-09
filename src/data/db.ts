// Base de datos local (IndexedDB). Funciona sin señal; la cola `cambios`
// guarda cada operación para sincronizarla con la nube cuando haya internet.
import Dexie, { type Table } from 'dexie';
import type { Cliente, Gasto, Pago, Prestamo } from '../engine/types';

export interface Cambio {
  seq?: number;
  tabla: 'clientes' | 'prestamos' | 'pagos' | 'gastos';
  registroId: string;
  accion: 'crear' | 'editar' | 'anular' | 'importar';
  antes?: unknown;
  despues?: unknown;
  usuario: string;
  fecha: string;        // ISO con hora
  sincronizado: 0 | 1;
}

export interface Ajuste { clave: string; valor: unknown }

class CobrosDB extends Dexie {
  clientes!: Table<Cliente, string>;
  prestamos!: Table<Prestamo, string>;
  pagos!: Table<Pago, string>;
  gastos!: Table<Gasto, string>;
  cambios!: Table<Cambio, number>;
  ajustes!: Table<Ajuste, string>;
  constructor() {
    super('cobros');
    this.version(1).stores({
      clientes: 'id, nombre',
      prestamos: 'id, clienteId, fecha',
      pagos: 'id, prestamoId, fecha, [prestamoId+fecha]',
      cambios: '++seq, tabla, registroId, sincronizado',
      ajustes: 'clave',
    });
    this.version(2).stores({ gastos: 'id, fecha, categoria' });
  }
}

export const db = new CobrosDB();

export async function usuarioActual(): Promise<string> {
  return ((await db.ajustes.get('usuario'))?.valor as string) ?? 'Administrador';
}

export function nuevoId(prefijo: string): string {
  return `${prefijo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
