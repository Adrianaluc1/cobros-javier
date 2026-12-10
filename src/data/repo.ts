// Operaciones con historial. Nada se borra: un pago equivocado se anula con motivo.
import { db, nuevoId, usuarioActual, type Cambio } from './db';
import { esPosibleDuplicado } from '../engine/calculos';
import { CATEGORIAS_GASTO, categoriaPorConcepto, type ClasePago, type Cliente, type Gasto, type Pago, type Prestamo } from '../engine/types';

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

/** Edita un gasto. El valor anterior queda en el historial de cambios. */
export async function editarGasto(id: string, cambios: { fecha: string; valor: number; concepto: string; categoria: string }) {
  if (!(cambios.valor > 0)) throw new Error('El valor debe ser mayor que cero');
  if (!cambios.concepto.trim()) throw new Error('Escribe el concepto');
  const u = await usuarioActual();
  await db.transaction('rw', db.gastos, db.cambios, async () => {
    const antes = await db.gastos.get(id);
    if (!antes) throw new Error('El gasto no existe');
    const despues: Gasto = { ...antes, ...cambios, concepto: cambios.concepto.trim(), id: antes.id,
      restaUtilidad: !!CATEGORIAS_GASTO.find((c) => c.nombre === cambios.categoria)?.resta };
    await db.gastos.put(despues);
    await registrar({ tabla: 'gastos', registroId: id, accion: 'editar', antes, despues }, u);
  });
}

/** Edita un pago. El valor anterior queda en el historial de cambios. */
export async function editarPago(id: string, cambios: Partial<Pick<Pago, 'fecha' | 'valor' | 'medio' | 'nota' | 'clase'>>) {
  if (cambios.valor !== undefined && !(cambios.valor > 0)) throw new Error('El valor debe ser mayor que cero');
  const u = await usuarioActual();
  await db.transaction('rw', db.pagos, db.cambios, async () => {
    const antes = await db.pagos.get(id);
    if (!antes) throw new Error('El pago no existe');
    const despues = { ...antes, ...cambios };
    await db.pagos.put(despues);
    await registrar({ tabla: 'pagos', registroId: id, accion: 'editar', antes, despues }, u);
  });
}

export async function editarPrestamo(id: string, cambios: Partial<Prestamo>) {
  const u = await usuarioActual();
  await db.transaction('rw', db.prestamos, db.cambios, async () => {
    const antes = await db.prestamos.get(id);
    if (!antes) throw new Error('El préstamo no existe');
    const despues = { ...antes, ...cambios, id: antes.id };
    if (!(despues.capital > 0) || !(despues.cuotas > 0)) throw new Error('Revisa capital y cuotas');
    await db.prestamos.put(despues);
    await registrar({ tabla: 'prestamos', registroId: id, accion: 'editar', antes, despues }, u);
  });
}

/** "Eliminar" un préstamo: sale de todas las listas y cálculos, pero queda en el historial. */
export async function eliminarPrestamo(id: string, motivo: string) {
  if (!motivo.trim()) throw new Error('Escribe el motivo');
  const u = await usuarioActual();
  await db.transaction('rw', db.prestamos, db.cambios, async () => {
    const antes = await db.prestamos.get(id);
    if (!antes) return;
    const despues = { ...antes, anulado: true, motivoAnulacion: motivo.trim() };
    await db.prestamos.put(despues);
    await registrar({ tabla: 'prestamos', registroId: id, accion: 'anular', antes, despues }, u);
  });
}

/** Pasa los gastos "RETIRO" a Operación del negocio (Adri 09/12). Queda en el historial. Devuelve cuántos cambió. */
export async function reclasificarRetiros(): Promise<number> {
  const malos = (await db.gastos.toArray()).filter((g) => categoriaPorConcepto(g.concepto, g.categoria) !== g.categoria);
  if (!malos.length) return 0;
  const u = await usuarioActual();
  await db.transaction('rw', db.gastos, db.cambios, async () => {
    for (const antes of malos) {
      const despues = { ...antes, categoria: categoriaPorConcepto(antes.concepto, antes.categoria), restaUtilidad: true };
      await db.gastos.put(despues);
      await registrar({ tabla: 'gastos', registroId: antes.id, accion: 'editar', antes, despues }, u);
    }
  });
  return malos.length;
}
