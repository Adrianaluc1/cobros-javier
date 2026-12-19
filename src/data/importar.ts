// Importa CONTROL_FINANCIERO_JAVIER.xlsx. Lee los valores ya calculados del Excel,
// valida, muestra un reporte y solo guarda al confirmar. Al final verifica el cuadre.
import readXlsxFile from 'read-excel-file/universal';
import { db } from './db';
import { estadoPrestamo } from '../engine/calculos';
import { hoyBogota } from '../engine/fechas';
import { CATEGORIAS_GASTO, categoriaPorConcepto, type Cliente, type Gasto, type Pago, type Prestamo } from '../engine/types';

type Fila = Record<string, unknown>;

function aFilas(data: unknown[][]): Fila[] {
  const enc = (data[0] ?? []).map((v) => String(v ?? '').trim());
  return data.slice(1).map((row, i) => {
    const f: Fila = { _fila: i + 2 };
    enc.forEach((h, j) => h && (f[h] = row[j] ?? null));
    return f;
  });
}

const fecha = (v: unknown): string | null => (v instanceof Date ? v.toISOString().slice(0, 10) : null);
const num = (v: unknown): number | undefined => (typeof v === 'number' && isFinite(v) && v !== 0 ? v : undefined);
const txt = (v: unknown): string | undefined => (v == null || String(v).trim() === '' ? undefined : String(v).trim());

export interface Reporte {
  clientes: Cliente[];
  prestamos: Prestamo[];
  pagos: Pago[];
  gastos: Gasto[];
  errores: string[];
  advertencias: string[];
  totales: { cartera: number; capitalPendiente: number; intereses: number };
}

const COLS = {
  PRESTAMOS: ['ID', 'TARJETA', 'CLIENTE', 'FECHA', 'CAPITAL', 'N° CUOTAS', 'INTERÉS X MES', 'N° MESES'],
  PAGOS: ['FECHA', 'TARJETA', 'VALOR', 'ID PRÉSTAMO', 'CLASE'],
  CLIENTES: ['NOMBRE Y APELLIDOS'],
  GASTOS: ['FECHA', 'VALOR', 'CONCEPTO', 'CATEGORÍA'],
};

export async function analizarExcel(archivo: ArrayBuffer): Promise<Reporte> {
  const libro = await readXlsxFile(archivo);
  const errores: string[] = [], advertencias: string[] = [];
  const hojas: Record<string, Fila[]> = {};
  for (const [h, cols] of Object.entries(COLS)) {
    const hoja = libro.find((x) => x.sheet === h);
    if (!hoja) { errores.push(`Falta la hoja ${h}`); continue; }
    hojas[h] = aFilas(hoja.data as unknown[][]);
    const enc = Object.keys(hojas[h][0] ?? {});
    for (const c of cols) if (!enc.includes(c)) errores.push(`La hoja ${h} no tiene la columna "${c}"`);
  }
  if (errores.length) return { clientes: [], prestamos: [], pagos: [], gastos: [], errores, advertencias, totales: { cartera: 0, capitalPendiente: 0, intereses: 0 } };

  const clientes = new Map<string, Cliente>();
  for (const f of hojas.CLIENTES) {
    const nombre = txt(f['NOMBRE Y APELLIDOS']);
    if (!nombre) continue;
    const id = nombre.toUpperCase();
    if (clientes.has(id)) { advertencias.push(`Cliente repetido en CLIENTES fila ${f._fila}: ${nombre}`); continue; }
    clientes.set(id, { id, nombre, telefono: txt(f['TELÉFONO']), direccion: txt(f['DIRECCIÓN']), localidad: txt(f['LOCALIDAD']), cc: txt(f['CC']) });
  }

  const prestamos: Prestamo[] = [];
  for (const f of hojas.PRESTAMOS) {
    if (!txt(f['TARJETA'])) continue;
    const fe = fecha(f['FECHA']);
    const cliente = txt(f['CLIENTE']) ?? '';
    if (!fe || !num(f['CAPITAL'])) { errores.push(`PRESTAMOS fila ${f._fila}: falta fecha o capital`); continue; }
    const cid = cliente.toUpperCase();
    if (!clientes.has(cid)) clientes.set(cid, { id: cid, nombre: cliente });
    prestamos.push({
      id: String(f['ID']), tarjeta: String(f['TARJETA']), clienteId: cid, cliente, fecha: fe,
      capital: Number(f['CAPITAL']), cuotas: Number(f['N° CUOTAS'] ?? 0), interes: Number(f['INTERÉS X MES'] ?? 0), meses: Number(f['N° MESES'] ?? 0),
      modalidad: txt(f['MODALIDAD']), diaCobro: txt(f['DÍA DE COBRO']), diasManual: num(f['DÍAS ENTRE CUOTAS (manual)']),
      tipo: f['TIPO'] === 'Reestructuración' ? 'Reestructuración' : 'Nuevo', tarjetaOrigen: txt(f['TARJETA ORIGEN (si es reestructuración)']),
      montoRefinanciado: num(f['MONTO REFINANCIADO (sin efectivo)']), interesCapitalizado: num(f['INTERÉS CAPITALIZADO']),
      abonosSinFecha: num(f['ABONOS ANTERIORES SIN FECHA']), nota: txt(f['NOTA']), filaOrigen: num(f['FILA ORIGEN']),
    });
  }
  const ids = new Set(prestamos.map((p) => p.id));

  const pagos: Pago[] = [];
  const vistos = new Set<string>();
  for (const f of hojas.PAGOS) {
    if (!txt(f['TARJETA'])) continue;
    const fe = fecha(f['FECHA']);
    const pid = String(f['ID PRÉSTAMO'] ?? '');
    const v = Number(f['VALOR'] ?? 0);
    if (!fe || !ids.has(pid) || !(v > 0)) { errores.push(`PAGOS fila ${f._fila}: fecha, préstamo o valor inválido`); continue; }
    const clave = `${pid}|${fe}|${v}`;
    if (vistos.has(clave)) advertencias.push(`PAGOS fila ${f._fila}: posible duplicado (se importa igual, como en el Excel)`);
    vistos.add(clave);
    const clase = f['CLASE'] === 'Cruce reestructuración' || f['CLASE'] === 'Ajuste' ? (f['CLASE'] as Pago['clase']) : 'Abono';
    pagos.push({
      id: `G-${String(f._fila).padStart(4, '0')}`, fecha: fe, prestamoId: pid, valor: v,
      medio: txt(f['MEDIO']) ?? 'Efectivo', // regla de Adri: vacío = efectivo
      clase, nota: txt(f['NOTA']), filaOrigen: num(f['FILA ORIGEN']),
      // conserva el orden de las filas dentro del mismo día, como el Excel
      creadoEn: new Date(Date.parse(fe) + Number(f._fila)).toISOString(),
    });
  }

  const gastos: Gasto[] = [];
  for (const f of hojas.GASTOS) {
    const v = Number(f['VALOR'] ?? 0);
    if (!(v > 0)) continue;
    const fe = fecha(f['FECHA']);
    if (!fe) advertencias.push(`GASTOS fila ${f._fila}: fecha inválida (${String(f['FECHA'])}); se importa sin fecha, corrígela en Gastos`);
    const categoria = categoriaPorConcepto(txt(f['CONCEPTO']) ?? '', txt(f['CATEGORÍA']) ?? 'Sin detalle');
    const cat = CATEGORIAS_GASTO.find((c) => c.nombre === categoria);
    gastos.push({
      id: `X-${String(f._fila).padStart(4, '0')}`, fecha: fe ?? '', valor: v, concepto: txt(f['CONCEPTO']) ?? '',
      categoria, restaUtilidad: f['RESTA EN UTILIDAD'] != null && categoria === txt(f['CATEGORÍA']) ? f['RESTA EN UTILIDAD'] === 'Sí' : !!cat?.resta,
      filaOrigen: num(f['FILA ORIGEN']),
    });
  }

  const totales = calcularTotales(prestamos, pagos, hoyBogota());
  return { clientes: [...clientes.values()], prestamos, pagos, gastos, errores, advertencias, totales };
}

export function calcularTotales(prestamos: Prestamo[], pagos: Pago[], corte: string) {
  const por = new Map<string, Pago[]>();
  for (const g of pagos) por.set(g.prestamoId, [...(por.get(g.prestamoId) ?? []), g]);
  let cartera = 0, capitalPendiente = 0, intereses = 0;
  for (const p of prestamos) {
    const s = estadoPrestamo(p, por.get(p.id) ?? [], corte);
    cartera += s.saldoTarjeta; capitalPendiente += s.saldoCapital; intereses += s.interesCobrado;
  }
  return { cartera, capitalPendiente, intereses };
}

/** Guarda la importación. Hace un respaldo de lo que había antes. */
export async function confirmarImportacion(r: Reporte) {
  if (r.errores.length) throw new Error('Corrige los errores antes de importar');
  const respaldo = await exportarJSON();
  await db.transaction('rw', [db.clientes, db.prestamos, db.pagos, db.gastos, db.cambios, db.ajustes], async () => {
    await db.ajustes.put({ clave: `respaldo-${new Date().toISOString()}`, valor: respaldo });
    // Teléfono, dirección, localidad y cédula escritos en la app se conservan si el Excel los trae vacíos.
    const clientesPrevios = new Map((await db.clientes.toArray()).map((c) => [c.id, c]));
    await db.clientes.bulkPut(r.clientes.map((c) => {
      const a = clientesPrevios.get(c.id);
      return a ? { ...c, telefono: c.telefono ?? a.telefono, direccion: c.direccion ?? a.direccion, localidad: c.localidad ?? a.localidad, cc: c.cc ?? a.cc } : c;
    }));
    // Lo que se define en la app (acuerdos de pago) no viene en el Excel: se conserva al reimportar.
    const previos = new Map((await db.prestamos.toArray()).map((p) => [p.id, p]));
    await db.prestamos.bulkPut(r.prestamos.map((p) => (previos.get(p.id)?.acuerdo ? { ...p, acuerdo: previos.get(p.id)!.acuerdo } : p)));
    await db.pagos.bulkPut(r.pagos); // mismo id por fila: reimportar no duplica
    await db.gastos.bulkPut(r.gastos);
    await db.cambios.add({ tabla: 'pagos', registroId: '*', accion: 'importar',
      despues: { clientes: r.clientes.length, prestamos: r.prestamos.length, pagos: r.pagos.length, gastos: r.gastos.length },
      usuario: 'Importación', fecha: new Date().toISOString(), sincronizado: 0 });
  });
}

export async function exportarJSON() {
  return {
    fecha: new Date().toISOString(),
    clientes: await db.clientes.toArray(),
    prestamos: await db.prestamos.toArray(),
    pagos: await db.pagos.toArray(),
    gastos: await db.gastos.toArray(),
  };
}
