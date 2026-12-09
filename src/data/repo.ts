// Operaciones con historial. Nada se borra: un pago equivocado se anula con motivo.
import { db, nuevoId, usuarioActual, type Cambio } from './db';
import { esPosibleDuplicado } from '../engine/calculos';
import { CATEGORIAS_GASTO, type ClasePago, type Cliente, type Gasto, type Pago, type Prestamo } from '../engine/types';

// El usuario se lee antes de abrir la transacción (IndexedDB no permite leer otra tabla dentro).
async function registrar(c: Omit<Cambio, 'usuario' | 'fecha' | 'sincronizado'>, usuario: string) {
  await db.cambios.add({ ...c, usuario, fecha: new Date().toISOString(), sincronizado: 0 });
}

export interface NuevoPago {
  prestamoId: string;
  fecha: string;
  valor: number;
  medio?: string;
  clase?: ClasePago;
  nota?: string;
}

/** Devuelve 'duplicado' si ya existe un pago igual y no se forzó. */
export async function registrarPago(np: NuevoPago, forzar = false): Promise<Pago | 'duplicado'> {
  if (!(np.valor > 0)) throw new Error('El valor debe ser mayor que cero');
  const existentes = await db.pagos.where('prestamoId').equals(np.prestamoId).toArray();
  if (!forzar && esPosibleDuplicado(np, existentes)) return 'duplicado';
  const pago: Pago = {
    id: nuevoId('G'),
    prestamoId: np.prestamoId,
    fecha: np.fecha,
    valor: np.valor,
    medio: np.medio || 'Efectivo',
    clase: np.clase ?? 'Abono',
    nota: np.nota,
    creadoPor: await usuarioActual(),
    creadoEn: new Date().toISOString(),
  };
  const u = pago.creadoPor!;
  await db.transaction('rw', db.pagos, db.cambios, async () => {
    await db.pagos.add(pago);
    await registrar({ tabla: 'pagos', registroId: pago.id, accion: 'crear', despues: pago }, u);
  });
  return pago;
}

export async function anularPago(id: string, motivo: string) {
  if (!motivo.trim()) throw new Error('Escribe el motivo de la anulación');
  const u = await usuarioActual();
  await db.transaction('rw', db.pagos, db.cambios, async () => {
    const antes = await db.pagos.get(id);
    if (!antes || antes.anulado) return;
    const despues = { ...antes, anulado: true, motivoAnulacion: motivo.trim() };
    await db.pagos.put(despues);
    await registrar({ tabla: 'pagos', registroId: id, accion: 'anular', antes, despues }, u);
  });
}

export async function guardarCliente(c: Omit<Cliente, 'id'> & { id?: string }) {
  const id = c.id ?? nuevoId('C');
  const antes = c.id ? await db.clientes.get(c.id) : undefined;
  const despues = { ...c, id } as Cliente;
  const u = await usuarioActual();
  await db.transaction('rw', db.clientes, db.cambios, async () => {
    await db.clientes.put(despues);
    await registrar({ tabla: 'clientes', registroId: id, accion: antes ? 'editar' : 'crear', antes, despues }, u);
  });
  return despues;
}

export async function crearPrestamo(p: Omit<Prestamo, 'id' | 'tarjeta'>) {
  const n = (await db.prestamos.count()) + 1;
  const id = `P-${String(n).padStart(4, '0')}`;
  const [y, m, d] = p.fecha.split('-').map(Number);
  const prestamo: Prestamo = { ...p, id, tarjeta: `${p.cliente.trim()} · ${d}/${m}/${y}` };
  if (await db.prestamos.get(id)) prestamo.id = nuevoId('P');
  const u = await usuarioActual();
  await db.transaction('rw', db.prestamos, db.cambios, async () => {
    await db.prestamos.add(prestamo);
    await registrar({ tabla: 'prestamos', registroId: prestamo.id, accion: 'crear', despues: prestamo }, u);
  });
  return prestamo;
}

export async function registrarGasto(g: { fecha: string; valor: number; concepto: string; categoria: string; medio?: string }) {
  if (!(g.valor > 0)) throw new Error('El valor debe ser mayor que cero');
  if (!g.concepto.trim()) throw new Error('Escribe el concepto');
  const u = await usuarioActual();
  const gasto: Gasto = { ...g, id: nuevoId('X'), concepto: g.concepto.trim(), restaUtilidad: !!CATEGORIAS_GASTO.find((c) => c.nombre === g.categoria)?.resta,
    creadoPor: u, creadoEn: new Date().toISOString() };
  await db.transaction('rw', db.gastos, db.cambios, async () => {
    await db.gastos.add(gasto);
    await registrar({ tabla: 'gastos', registroId: gasto.id, accion: 'crear', despues: gasto }, u);
  });
  return gasto;
}

export async function anularGasto(id: string, motivo: string) {
  if (!motivo.trim()) throw new Error('Escribe el motivo de la anulación');
  const u = await usuarioActual();
  await db.transaction('rw', db.gastos, db.cambios, async () => {
    const antes = await db.gastos.get(id);
    if (!antes || antes.anulado) return;
    const despues = { ...antes, anulado: true, motivoAnulacion: motivo.trim() };
    await db.gastos.put(despues);
    await registrar({ tabla: 'gastos', registroId: id, accion: 'anular', antes, despues }, u);
  });
}
