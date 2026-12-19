import { useMemo, useState } from 'react';
import { calcularPagos, diasEntreCuotas, estadoPrestamo, tocaCobrar, valorCuota, valorFinal, type ItemCobro } from '../engine/calculos';
import { DIAS_COBRO } from '../engine/diasCobro';
import { hoyBogota } from '../engine/fechas';
import type { AcuerdoPago, Cliente, Pago, Prestamo } from '../engine/types';
import { anularPago, editarPago, editarPrestamo, eliminarPrestamo, guardarCliente } from '../data/repo';
import { cop, fechaCorta, type Datos } from './datos';
import { PagoSheet } from './PagoSheet';

export function Clientes({ datos }: { datos: Datos }) {
  const hoy = hoyBogota();
  const [buscar, setBuscar] = useState('');
  const [soloActivos, setSoloActivos] = useState(true);
  const [sel, setSel] = useState<Prestamo | null>(null);

  const filas = useMemo(() => datos.prestamos.map((p) => ({ p, e: estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], hoy) })), [datos, hoy]);
  const visibles = filas
    .filter((f) => !soloActivos || f.e.activa)
    .filter((f) => !buscar || f.p.cliente.toLowerCase().includes(buscar.toLowerCase()) || f.p.tarjeta.toLowerCase().includes(buscar.toLowerCase()))
    .sort((a, b) => b.e.atraso - a.e.atraso || a.p.cliente.localeCompare(b.p.cliente));

  if (sel) return <DetallePrestamo p={sel} datos={datos} volver={() => setSel(null)} />;
  return (
    <section>
      <div className="filtros">
        <input placeholder="Buscar cliente o tarjeta" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <label className="check"><input type="checkbox" checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} /> Solo activos</label>
      </div>
      <p className="sub">{visibles.length} préstamos · saldo {cop(visibles.reduce((s, f) => s + f.e.saldoTarjeta, 0))}</p>
      <ul className="lista">
        {visibles.map(({ p, e }) => (
          <li key={p.id} className="item" onClick={() => setSel(p)}>
            <div className="item-main"><b>{p.cliente}</b><small>{[datos.clientes.get(p.clienteId)?.direccion, datos.clientes.get(p.clienteId)?.localidad, p.tarjeta].filter(Boolean).join(' · ')}</small></div>
            <div className="item-val"><b>{cop(e.saldoTarjeta)}</b><span className={`estado ${e.alerta.replace(' ', '-').toLowerCase()}`}>{e.alerta}</span></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DetallePrestamo({ p: inicial, datos, volver }: { p: Prestamo; datos: Datos; volver: () => void }) {
  const hoy = hoyBogota();
  // Usa la versión más reciente del préstamo (después de editarlo).
  const p = datos.prestamos.find((x) => x.id === inicial.id) ?? inicial;
  const pagos = datos.pagosPorPrestamo.get(p.id) ?? [];
  const e = estadoPrestamo(p, pagos, hoy);
  const calc = calcularPagos(p, pagos);
  const anulados = pagos.filter((g) => g.anulado);
  const c = datos.clientes.get(p.clienteId);
  const [pagar, setPagar] = useState(false);
  const [editando, setEditando] = useState(false);
  const [acordando, setAcordando] = useState(false);
  const [editPago, setEditPago] = useState<Pago | null>(null);
  const [editCliente, setEditCliente] = useState(false);
  const item: ItemCobro = {
    prestamo: p, estado: e, pagadoHoy: 0, estadoCobro: 'Pendiente',
    cuotaHoy: tocaCobrar(p, hoy) ? Math.min(e.valorCuota, e.saldoTarjeta) : 0, atrasadoAntes: e.atraso,
  };
  async function eliminarP(id: string) {
    const motivo = prompt('¿Por qué eliminas este pago? (queda en el historial)');
    if (motivo) await anularPago(id, motivo);
  }
  async function eliminarPr() {
    const motivo = prompt(`¿Por qué eliminas el préstamo ${p.tarjeta}? Sale de todas las listas y cálculos, pero queda en el historial.`);
    if (motivo) { await eliminarPrestamo(p.id, motivo); volver(); }
  }
  if (!datos.prestamos.find((x) => x.id === inicial.id)) return <section><p>Este préstamo fue eliminado.</p><button className="link" onClick={volver}>‹ Volver</button></section>;
  if (editando) return <EditarPrestamo p={p} cerrar={() => setEditando(false)} />;
  if (acordando) return <FormAcuerdo p={p} cerrar={() => setAcordando(false)} />;
  if (editCliente) return <EditarCliente c={c ?? { id: p.clienteId, nombre: p.cliente }} cerrar={() => setEditCliente(false)} />;
  return (
    <section>
      <button className="link" onClick={volver}>‹ Volver</button>
      <h2>{p.cliente}</h2>
      <p className="sub">
        {[c?.telefono, c?.direccion, c?.localidad].filter(Boolean).join(' · ') || 'Sin teléfono ni dirección'}{' '}
        <button className="link" onClick={() => setEditCliente(true)}>{c?.direccion || c?.telefono ? 'Editar datos' : 'Agregar dirección y teléfono'}</button>
      </p>
      <div className="kpis">
        <div><span>Prestado</span><b>{cop(p.capital)}</b><small>{fechaCorta(p.fecha)} · {(p.interes * 100).toFixed(1)}% × {p.meses} meses</small></div>
        <div><span>Valor final</span><b>{cop(e.valorFinal)}</b><small>{p.cuotas} cuotas de {cop(e.valorCuota)} · {frecuencia(p)}</small></div>
        <div><span>Saldo</span><b>{cop(e.saldoTarjeta)}</b><small>Capital {cop(e.saldoCapital)}</small></div>
        <div><span>Estado</span><b className={e.atraso ? 'rojo' : ''}>{e.alerta}</b><small>{e.atraso ? `Atrasado ${cop(e.atraso)}` : `Vence ${fechaCorta(e.fechaTerminacion)}`}</small></div>
      </div>
      {p.acuerdo && <div className="aviso-acuerdo"><b>Acuerdo de pago:</b> {textoAcuerdo(p.acuerdo)} desde el {fechaCorta(p.acuerdo.desde)}.{p.acuerdo.nota ? ` ${p.acuerdo.nota}` : ''} El atraso se mide contra este acuerdo.</div>}
      {p.abonosSinFecha ? <p className="sub">Incluye {cop(p.abonosSinFecha)} de abonos anteriores sin fecha (saldo de apertura del Excel).</p> : null}
      <div className="botones">
        {e.activa && <button className="primario" onClick={() => setPagar(true)}>Registrar pago</button>}
        <button className="secundario" onClick={() => setEditando(true)}>Editar préstamo</button>
        {e.activa && <button className="secundario" onClick={() => setAcordando(true)}>{p.acuerdo ? 'Cambiar acuerdo' : 'Acuerdo de pago'}</button>}
        <button className="secundario rojo" onClick={eliminarPr}>Eliminar préstamo</button>
      </div>
      <h3>Pagos</h3>
      <div className="tabla-scroll"><table className="tabla">
        <thead><tr><th>Fecha</th><th>Valor</th><th>Capital</th><th>Interés</th><th></th></tr></thead>
        <tbody>
          {[...calc].reverse().map((g) => (
            <tr key={g.id}>
              <td>{fechaCorta(g.fecha)}<small>{g.clase !== 'Abono' ? g.clase : g.medio}</small></td>
              <td>{cop(g.valor)}</td><td>{cop(g.capital)}</td><td>{cop(g.interes)}</td>
              <td className="acciones">
                <button className="link" onClick={() => setEditPago(g)}>Editar</button>
                <button className="link rojo" onClick={() => eliminarP(g.id)}>Eliminar</button>
              </td>
            </tr>
          ))}
          {anulados.map((g) => (
            <tr key={g.id} className="anulado"><td>{fechaCorta(g.fecha)}</td><td>{cop(g.valor)}</td><td colSpan={3}>Eliminado: {g.motivoAnulacion}</td></tr>
          ))}
        </tbody>
      </table></div>
      {pagar && <PagoSheet item={item} fecha={hoy} datos={datos} onClose={() => setPagar(false)} />}
      {editPago && <EditarPago pago={editPago} cerrar={() => setEditPago(null)} />}
    </section>
  );
}

/** Teléfono, dirección, localidad y cédula del cliente. Se guardan en la ficha y suben a la nube. */
function EditarCliente({ c, cerrar }: { c: Cliente; cerrar: () => void }) {
  const [f, setF] = useState({ telefono: c.telefono ?? '', direccion: c.direccion ?? '', localidad: c.localidad ?? '', cc: c.cc ?? '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  async function guardar() {
    setError('');
    const limpio = (v: string) => v.trim() || undefined;
    try {
      await guardarCliente({ ...c, telefono: limpio(f.telefono), direccion: limpio(f.direccion), localidad: limpio(f.localidad), cc: limpio(f.cc) });
      cerrar();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <section className="form">
      <button className="link" onClick={cerrar}>‹ Volver</button>
      <h2>Datos del cliente · {c.nombre}</h2>
      <label className="campo">Dirección<input value={f.direccion} onChange={set('direccion')} placeholder="Calle, barrio o referencia" /></label>
      <label className="campo">Localidad / pueblo<input value={f.localidad} onChange={set('localidad')} /></label>
      <label className="campo">Teléfono<input inputMode="tel" value={f.telefono} onChange={set('telefono')} /></label>
      <label className="campo">Cédula<input inputMode="numeric" value={f.cc} onChange={set('cc')} /></label>
      {error && <p className="rojo">{error}</p>}
      <button className="primario" onClick={guardar}>Guardar</button>
    </section>
  );
}

export function tipoFrecuencia(p: Prestamo): string {
  const z = diasEntreCuotas(p);
  if (!z) return p.modalidad ?? '—';
  if (z <= 2) return 'Diario';
  if (z <= 8) return 'Semanal';
  if (z <= 16) return 'Quincenal';
  if (z >= 28 && z <= 32) return 'Mensual';
  return `Cada ${z} días`;
}

export function frecuencia(p: Prestamo): string {
  const t = tipoFrecuencia(p);
  // Adri (09/12): los diarios se muestran solo como "Diario", sin días.
  return p.diaCobro && t !== 'Diario' ? `${t} · ${p.diaCobro}` : t;
}

export function EditarPago({ pago, cerrar }: { pago: Pago; cerrar: () => void }) {
  const [f, setF] = useState({ fecha: pago.fecha, valor: String(pago.valor), medio: pago.medio, nota: pago.nota ?? '' });
  const [error, setError] = useState('');
  async function guardar() {
    try { await editarPago(pago.id, { fecha: f.fecha, valor: Number(f.valor), medio: f.medio, nota: f.nota || undefined }); cerrar(); }
    catch (e) { setError((e as Error).message); }
  }
  return (
    <div className="hoja-fondo" onClick={cerrar}>
      <div className="hoja form" onClick={(e) => e.stopPropagation()}>
        <header><b>Editar pago</b><button className="cerrar" onClick={cerrar}>×</button></header>
        <label className="campo">Fecha<input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></label>
        <label className="campo">Valor<input inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value.replace(/\D/g, '') })} /></label>
        <label className="campo">Medio<select value={f.medio} onChange={(e) => setF({ ...f, medio: e.target.value })}>
          {['Efectivo', 'Nequi', 'Transferencia', 'Daviplata', 'Cruce'].map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="campo">Nota<input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} /></label>
        {error && <p className="rojo">{error}</p>}
        <p className="sub">El valor anterior queda guardado en el historial.</p>
        <button className="primario" onClick={guardar}>Guardar cambios</button>
      </div>
    </div>
  );
}

function EditarPrestamo({ p, cerrar }: { p: Prestamo; cerrar: () => void }) {
  const [f, setF] = useState({
    fecha: p.fecha, capital: String(p.capital), interes: String(+(p.interes * 100).toFixed(2)), meses: String(p.meses),
    cuotas: String(p.cuotas), diaCobro: p.diaCobro ?? '', diasManual: p.diasManual ? String(p.diasManual) : '', nota: p.nota ?? '',
  });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const borr: Prestamo = { ...p, fecha: f.fecha, capital: Number(f.capital) || 0, interes: (Number(f.interes) || 0) / 100, meses: Number(f.meses) || 0,
    cuotas: Number(f.cuotas) || 0, diaCobro: f.diaCobro || undefined, diasManual: Number(f.diasManual) || undefined };
  async function guardar() {
    try {
      await editarPrestamo(p.id, { fecha: borr.fecha, capital: borr.capital, interes: borr.interes, meses: borr.meses, cuotas: borr.cuotas,
        diaCobro: borr.diaCobro, diasManual: borr.diasManual, nota: f.nota || undefined });
      cerrar();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <section className="form">
      <button className="link" onClick={cerrar}>‹ Volver</button>
      <h2>Editar préstamo · {p.cliente}</h2>
      <div className="fila2">
        <label className="campo">Fecha<input type="date" value={f.fecha} onChange={set('fecha')} /></label>
        <label className="campo">Capital<input inputMode="numeric" value={f.capital} onChange={(e) => setF({ ...f, capital: e.target.value.replace(/\D/g, '') })} /></label>
      </div>
      <div className="fila3">
        <label className="campo">Interés % mes<input inputMode="decimal" value={f.interes} onChange={set('interes')} /></label>
        <label className="campo">Meses<input inputMode="decimal" value={f.meses} onChange={set('meses')} /></label>
        <label className="campo">Cuotas<input inputMode="numeric" value={f.cuotas} onChange={set('cuotas')} /></label>
      </div>
      <h3>Tiempos de cobro</h3>
      <div className="fila2">
        <label className="campo">Días de cobro
          <select value={f.diaCobro} onChange={set('diaCobro')}>
            <option value="">Según la frecuencia</option>
            {Object.keys(DIAS_COBRO).map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        <label className="campo">Días entre cuotas (manual)<input inputMode="numeric" placeholder={`Automático: ${diasEntreCuotas({ ...borr, diasManual: undefined }) ?? '—'}`} value={f.diasManual} onChange={set('diasManual')} /></label>
      </div>
      <label className="campo">Nota<input value={f.nota} onChange={set('nota')} /></label>
      <div className="resumen">
        <div><span>Valor final</span><b>{cop(valorFinal(borr))}</b></div>
        <div><span>Cuota</span><b>{cop(valorCuota(borr))}</b></div>
        <div><span>Frecuencia</span><b>{frecuencia(borr)}</b></div>
      </div>
      {error && <p className="rojo">{error}</p>}
      <p className="sub">Los datos anteriores quedan guardados en el historial.</p>
      <button className="primario" onClick={guardar}>Guardar cambios</button>
    </section>
  );
}

const FRECUENCIAS: [string, number][] = [['Diario', 1], ['Semanal', 7], ['Quincenal', 15], ['Mensual', 30]];

export function textoAcuerdo(a: AcuerdoPago): string {
  const f = FRECUENCIAS.find(([, d]) => d === a.cadaDias)?.[0] ?? `cada ${a.cadaDias} días`;
  return `${cop(a.valor)} ${f.toLowerCase()}${a.diaCobro ? ` (${a.diaCobro})` : ''}`;
}

/** Acuerdo de pago: lo que el cobrador pacta con el cliente. Desde la fecha de inicio, el cobro y el atraso siguen este acuerdo. */
function FormAcuerdo({ p, cerrar }: { p: Prestamo; cerrar: () => void }) {
  const a = p.acuerdo;
  const [f, setF] = useState({ desde: a?.desde ?? hoyBogota(), valor: a ? String(a.valor) : '', cadaDias: String(a?.cadaDias ?? 7), diaCobro: a?.diaCobro ?? '', nota: a?.nota ?? '' });
  const [error, setError] = useState('');
  async function guardar() {
    const valor = Number(f.valor);
    if (!(valor > 0)) return setError('Escribe el valor pactado');
    try {
      await editarPrestamo(p.id, { acuerdo: { desde: f.desde, valor, cadaDias: Number(f.cadaDias), diaCobro: f.diaCobro || undefined, nota: f.nota || undefined, creadoEn: new Date().toISOString() } });
      cerrar();
    } catch (e) { setError((e as Error).message); }
  }
  async function quitar() {
    if (!confirm('¿Quitar el acuerdo? El préstamo vuelve a medirse con sus cuotas originales.')) return;
    await editarPrestamo(p.id, { acuerdo: undefined }); cerrar();
  }
  return (
    <section className="form">
      <button className="link" onClick={cerrar}>‹ Volver</button>
      <h2>Acuerdo de pago · {p.cliente}</h2>
      <p className="sub">Úsalo cuando el cliente pacta otro valor o frecuencia (por ejemplo $50.000 cada martes). Desde la fecha de inicio, Cobros del día le pide el valor pactado y el atraso se mide contra el acuerdo. Los cambios quedan en el historial.</p>
      <label className="campo">Desde<input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
      <label className="campo">Valor pactado por cobro<input inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value.replace(/\D/g, '') })} /></label>
      <label className="campo">Frecuencia<select value={f.cadaDias} onChange={(e) => setF({ ...f, cadaDias: e.target.value })}>
        {FRECUENCIAS.map(([t, d]) => <option key={d} value={d}>{t}</option>)}</select></label>
      <label className="campo">Día de cobro (opcional)<select value={f.diaCobro} onChange={(e) => setF({ ...f, diaCobro: e.target.value })}>
        <option value="">Según la fecha de inicio</option>
        {Object.keys(DIAS_COBRO).map((d) => <option key={d}>{d}</option>)}</select></label>
      <label className="campo">Nota<input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej. pactado con el cobrador" /></label>
      {error && <p className="rojo">{error}</p>}
      <div className="botones">
        <button className="primario" onClick={guardar}>Guardar acuerdo</button>
        {a && <button className="secundario rojo" onClick={quitar}>Quitar acuerdo</button>}
      </div>
    </section>
  );
}
