// Registrar pago, Cartera, Gastos y Cierre de caja.
import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { cobrosDelDia, estadoPrestamo, type ItemCobro } from '../engine/calculos';
import { hoyBogota, sumarDias } from '../engine/fechas';
import { resumen, todosLosPagosCalculados } from '../engine/reportes';
import { CATEGORIAS_GASTO, type Alerta } from '../engine/types';
import { anularGasto, editarGasto, registrarGasto, registrarPago } from '../data/repo';
import { Recibo } from './Recibo';
import { cop, fechaCorta, type Datos } from './datos';
import { DetallePrestamo, EditarPago } from './Clientes';
import type { Pago, Prestamo } from '../engine/types';

export function RegistrarPago({ datos }: { datos: Datos }) {
  const [fecha, setFecha] = useState(hoyBogota());
  const [q, setQ] = useState('');
  const [recibo, setRecibo] = useState<{ pago: Pago; p: Prestamo } | null>(null);
  const lista = useMemo(() => cobrosDelDia(datos.prestamos, datos.pagosPorPrestamo, fecha)
    .sort((x, y) => x.prestamo.cliente.localeCompare(y.prestamo.cliente)), [datos, fecha]);
  const enLista = new Set(lista.map((i) => i.prestamo.id));
  const otros = q.trim() ? datos.prestamos
    .filter((p) => !enLista.has(p.id) && (p.cliente + ' ' + p.tarjeta).toLowerCase().includes(q.toLowerCase()))
    .map((p) => {
      const e = estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], sumarDias(fecha, -1));
      return { prestamo: p, estado: e, cuotaHoy: 0, atrasadoAntes: e.atraso, pagadoHoy: 0, estadoCobro: 'Pendiente' as const };
    }).filter((i) => i.estado.activa).slice(0, 15) : [];
  const [verAtrasados, setVerAtrasados] = useState(false);
  const coincide = (i: ItemCobro) => !q || i.prestamo.cliente.toLowerCase().includes(q.toLowerCase());
  // Solo a quien le toca cuota ese día (o ya pagó). Los atrasados sin cuota ese día van aparte.
  const vis = lista.filter((i) => (i.cuotaHoy > 0 || i.pagadoHoy > 0) && coincide(i));
  const atrasados = lista.filter((i) => i.cuotaHoy === 0 && i.pagadoHoy === 0 && coincide(i));
  const totalHoy = vis.reduce((s, i) => s + i.cuotaHoy, 0);
  const cobrado = lista.reduce((s, i) => s + i.pagadoHoy, 0);
  return (
    <section>
      <div className="barra-fecha">
        <button onClick={() => setFecha(sumarDias(fecha, -1))}>‹</button>
        <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        <button onClick={() => setFecha(sumarDias(fecha, 1))}>›</button>
        <span className="sub" style={{ margin: 0 }}>Cobrado: <b className="verde">{cop(cobrado)}</b> · {lista.filter((i) => i.pagadoHoy > 0).length} de {vis.length} para hoy</span>
      </div>
      <div className="filtros"><input placeholder="Filtrar o buscar otro cliente" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <p className="sub">Escribe el valor y pulsa Enter o el botón verde. Si dejas la casilla vacía, se registra la cuota.</p>
      <div className="scroll-x">
        <table className="tabla tabla-pagos">
          <thead><tr><th>Cliente</th><th>Cuota</th><th>Atrasado</th><th>Saldo</th><th>Valor recibido</th><th></th></tr></thead>
          <tbody>
            <tr><td colSpan={6} className="sep">Pagos para hoy · {vis.length} clientes · {cop(totalHoy)}</td></tr>
            {vis.map((i) => <FilaPago key={i.prestamo.id} item={i} fecha={fecha} datos={datos} onRecibo={(pago) => setRecibo({ pago, p: i.prestamo })} />)}
            {vis.length === 0 && <tr><td colSpan={6} className="sub">A nadie le toca cuota este día.</td></tr>}
            {atrasados.length > 0 && <tr><td colSpan={6} className="sep">
              <button className="link" onClick={() => setVerAtrasados(!verAtrasados)}>{verAtrasados ? '▾' : '▸'} Atrasados que no les toca hoy · {atrasados.length} · {cop(atrasados.reduce((s, i) => s + i.atrasadoAntes, 0))}</button>
            </td></tr>}
            {(verAtrasados || q) && atrasados.map((i) => <FilaPago key={i.prestamo.id} item={i} fecha={fecha} datos={datos} onRecibo={(pago) => setRecibo({ pago, p: i.prestamo })} />)}
            {otros.length > 0 && <tr><td colSpan={6} className="sep">Otros préstamos activos</td></tr>}
            {otros.map((i) => <FilaPago key={i.prestamo.id} item={i} fecha={fecha} datos={datos} onRecibo={(pago) => setRecibo({ pago, p: i.prestamo })} />)}
          </tbody>
        </table>
      </div>
      {recibo && <Recibo pago={recibo.pago} prestamo={recibo.p} cliente={datos.clientes.get(recibo.p.clienteId)}
        saldo={estadoPrestamo(recibo.p, datos.pagosPorPrestamo.get(recibo.p.id) ?? [], fecha).saldoTarjeta} onClose={() => setRecibo(null)} />}
    </section>
  );
}

function FilaPago({ item, fecha, datos, onRecibo }: { item: ItemCobro; fecha: string; datos: Datos; onRecibo: (p: Pago) => void }) {
  const p = item.prestamo;
  const pagos = datos.pagosPorPrestamo.get(p.id) ?? [];
  const e = estadoPrestamo(p, pagos, fecha);
  const sugerido = Math.round(Math.min(item.cuotaHoy || e.valorCuota, e.saldoTarjeta + item.pagadoHoy));
  const [valor, setValor] = useState('');
  const [medio, setMedio] = useState('Efectivo');
  const [ocupado, setOcupado] = useState(false);
  const [ultimo, setUltimo] = useState<Pago | null>(null);
  const [editar, setEditar] = useState<Pago | null>(null);
  const delDia = pagos.filter((x) => !x.anulado && x.fecha === fecha && x.clase === 'Abono');
  async function registrar() {
    const v = Number(valor) || sugerido;
    if (!(v > 0)) return;
    setOcupado(true);
    try {
      let r = await registrarPago({ prestamoId: p.id, fecha, valor: v, medio });
      if (r === 'duplicado' && confirm(`${p.cliente} ya tiene un pago de ${cop(v)} este día. ¿Registrar otro igual?`))
        r = await registrarPago({ prestamoId: p.id, fecha, valor: v, medio }, true);
      if (r !== 'duplicado') { setUltimo(r); setValor(''); }
    } finally { setOcupado(false); }
  }
  const pagado = item.pagadoHoy > 0;
  return (
    <tr className={pagado ? 'pagada' : ''}>
      <td>{p.cliente}{p.acuerdo && <span className="tag-acuerdo">Acuerdo</span>}<small>{pagado ? <span className="verde">Pagó {cop(item.pagadoHoy)}</span> : p.tarjeta}</small></td>
      <td data-l="Cuota">{cop(item.cuotaHoy || e.valorCuota)}</td>
      <td data-l="Atrasado" className={item.atrasadoAntes ? 'rojo' : ''}>{cop(item.atrasadoAntes)}</td>
      <td data-l="Saldo">{cop(e.saldoTarjeta)}</td>
      <td className="celda-valor">
        <input inputMode="numeric" placeholder={cop(sugerido)} value={valor} disabled={ocupado}
          onChange={(ev) => setValor(ev.target.value.replace(/\D/g, ''))} onKeyDown={(ev) => ev.key === 'Enter' && registrar()} />
        <select value={medio} onChange={(ev) => setMedio(ev.target.value)} aria-label="Medio de pago">
          {['Efectivo', 'Nequi', 'Transferencia', 'Daviplata'].map((m) => <option key={m}>{m}</option>)}
        </select>
      </td>
      <td className="acciones">
        <button className="btn-ok" disabled={ocupado} onClick={registrar} aria-label={`Registrar pago de ${p.cliente}`}><Check size={18} strokeWidth={2.5} /></button>
        {delDia.map((x) => (
          <button key={x.id} className="link" onClick={() => setEditar(x)} title="Editar este pago">Editar {delDia.length > 1 ? cop(x.valor) : ''}</button>
        ))}
        {ultimo && <button className="link" onClick={() => onRecibo(ultimo)}>Recibo</button>}
        {editar && <EditarPago pago={editar} cerrar={() => setEditar(null)} />}
      </td>
    </tr>
  );
}

const PESTANAS: (Alerta | 'Todos')[] = ['Todos', 'EN ATRASO', 'VENCIDO', 'POR VENCER', 'AL DÍA'];
const NOMBRE: Record<string, string> = { Todos: 'Todos', 'EN ATRASO': 'En atraso', VENCIDO: 'En mora (vencidos)', 'POR VENCER': 'Por vencer', 'AL DÍA': 'Al día' };

export function Cartera({ datos }: { datos: Datos }) {
  const hoy = hoyBogota();
  const [tab, setTab] = useState<(typeof PESTANAS)[number]>('EN ATRASO');
  const [orden, setOrden] = useState<'atraso' | 'saldo' | 'nombre'>('atraso');
  const [sel, setSel] = useState<Prestamo | null>(null);
  const filas = useMemo(() => datos.prestamos
    .map((p) => ({ p, e: estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], hoy) }))
    .filter((x) => x.e.activa), [datos, hoy]);
  if (sel) return <DetallePrestamo p={sel} datos={datos} volver={() => setSel(null)} />;
  const vis = filas.filter((x) => tab === 'Todos' || x.e.alerta === tab).sort((a, b) =>
    orden === 'nombre' ? a.p.cliente.localeCompare(b.p.cliente) : orden === 'saldo' ? b.e.saldoTarjeta - a.e.saldoTarjeta
      : (b.e.atraso + b.e.diasVencido * 1e6) - (a.e.atraso + a.e.diasVencido * 1e6));
  const suma = (t: string) => filas.filter((x) => t === 'Todos' || x.e.alerta === t);
  return (
    <section>
      <div className="chips">
        {PESTANAS.map((t) => (
          <button key={t} className={tab === t ? 'chip on' : 'chip'} onClick={() => setTab(t)}>
            {NOMBRE[t]}<small>{suma(t).length} · {cop(suma(t).reduce((s, x) => s + (t === 'EN ATRASO' ? x.e.atraso : x.e.saldoTarjeta), 0))}</small>
          </button>
        ))}
      </div>
      <div className="filtros">
        <select value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)}>
          <option value="atraso">Ordenar por atraso</option><option value="saldo">Ordenar por saldo</option><option value="nombre">Ordenar por nombre</option>
        </select>
      </div>
      <p className="sub">Mora = se venció el plazo total sin pagar. En atraso = tiene cuotas vencidas, pero el préstamo sigue en plazo.</p>
      <ul className="lista">
        {vis.map(({ p, e }) => (
          <li key={p.id} className="item" onClick={() => setSel(p)}>
            <div className="item-main"><b>{p.cliente}</b><small>{p.tarjeta}</small>
              <small className={e.atraso || e.diasVencido ? 'rojo' : ''}>
                {e.alerta === 'VENCIDO' ? `Vencido hace ${e.diasVencido} días` : e.atraso ? `Atrasado ${cop(e.atraso)} · ${e.cuotasAtrasadas} cuotas` : `Termina ${fechaCorta(e.fechaTerminacion)}`}
              </small></div>
            <div className="item-val"><b>{cop(e.saldoTarjeta)}</b><span className={`estado ${e.alerta.replace(' ', '-').toLowerCase()}`}>{NOMBRE[e.alerta] ?? e.alerta}</span></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Gastos({ datos }: { datos: Datos }) {
  const [f, setF] = useState({ fecha: hoyBogota(), valor: '', concepto: '', categoria: CATEGORIAS_GASTO[0].nombre, medio: 'Efectivo' });
  const [error, setError] = useState('');
  const [mes, setMes] = useState(hoyBogota().slice(0, 7));
  const [editando, setEditando] = useState<string | null>(null);
  async function guardar() {
    setError('');
    try {
      if (editando) {
        await editarGasto(editando, { fecha: f.fecha, valor: Number(f.valor), concepto: f.concepto, categoria: f.categoria });
        cancelar();
      } else { await registrarGasto({ ...f, valor: Number(f.valor) }); setF({ ...f, valor: '', concepto: '' }); }
    }
    catch (e) { setError((e as Error).message); }
  }
  function editar(g: (typeof datos.gastos)[number]) {
    setEditando(g.id); setError('');
    setF({ ...f, fecha: g.fecha || hoyBogota(), valor: String(g.valor), concepto: g.concepto, categoria: CATEGORIAS_GASTO.some((c) => c.nombre === g.categoria) ? g.categoria : 'Sin detalle' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function cancelar() { setEditando(null); setF({ ...f, fecha: hoyBogota(), valor: '', concepto: '', categoria: CATEGORIAS_GASTO[0].nombre }); }
  async function anular(id: string) { const m = prompt('Motivo de la anulación:'); if (m) await anularGasto(id, m); }
  const lista = datos.gastos.filter((g) => mes === 'todos' || (g.fecha || '').startsWith(mes) || (!g.fecha && mes === 'sin')).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const meses = [...new Set(datos.gastos.map((g) => g.fecha ? g.fecha.slice(0, 7) : 'sin'))].sort().reverse();
  if (!meses.includes(hoyBogota().slice(0, 7))) meses.unshift(hoyBogota().slice(0, 7));
  const totalMes = lista.filter((g) => !g.anulado).reduce((s, g) => s + g.valor, 0);
  const totalTodo = datos.gastos.filter((g) => !g.anulado).reduce((s, g) => s + g.valor, 0);
  const porCat = CATEGORIAS_GASTO.map((c) => ({ ...c, total: lista.filter((g) => !g.anulado && g.categoria === c.nombre).reduce((s, g) => s + g.valor, 0) }));
  return (
    <section>
      <div className="panel form">
        <h3>{editando ? 'Editar gasto' : 'Nuevo gasto'}</h3>
        <div className="fila2">
          <label className="campo">Fecha<input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></label>
          <label className="campo">Valor<input inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value.replace(/\D/g, '') })} /></label>
        </div>
        <label className="campo">Concepto<input value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} /></label>
        <label className="campo">Categoría
          <select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
            {CATEGORIAS_GASTO.map((c) => <option key={c.nombre} value={c.nombre}>{c.nombre}</option>)}
          </select>
        </label>
        {error && <p className="rojo">{error}</p>}
        <button className="primario" onClick={guardar}>{editando ? 'Guardar cambios' : 'Guardar gasto'}</button>
        {editando && <button className="link" onClick={cancelar} style={{ marginLeft: 12 }}>Cancelar</button>}
      </div>
      <div className="filtros" style={{ marginTop: 12 }}>
        <select value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="todos">Todos los meses</option>
          {meses.map((m) => <option key={m} value={m}>{m === 'sin' ? 'Sin fecha' : m.slice(5) + '/' + m.slice(0, 4)}</option>)}
        </select>
      </div>
      <div className="kpis">
        <div><span>Total del período</span><b>{cop(totalMes)}</b><small>{lista.filter((g) => !g.anulado).length} gastos</small></div>
        <div><span>Total histórico</span><b>{cop(totalTodo)}</b><small>{datos.gastos.filter((g) => !g.anulado).length} gastos registrados</small></div>
      </div>
      <div className="kpis">{porCat.filter((c) => c.total).map((c) => <div key={c.nombre}><span>{c.nombre}</span><b>{cop(c.total)}</b></div>)}</div>
      <div className="tabla-scroll"><table className="tabla">
        <thead><tr><th>Fecha</th><th>Concepto</th><th>Valor</th><th></th></tr></thead>
        <tbody>{lista.map((g) => (
          <tr key={g.id} className={g.anulado ? 'anulado' : ''}>
            <td>{g.fecha ? fechaCorta(g.fecha) : 'Sin fecha'}</td><td style={{ textAlign: 'left' }}>{g.concepto}<small>{g.anulado ? `Eliminado: ${g.motivoAnulacion}` : g.categoria}</small></td>
            <td>{cop(g.valor)}</td><td className="acciones">{!g.anulado && <><button className="link" onClick={() => editar(g)}>Editar</button> <button className="link rojo" onClick={() => anular(g.id)}>Eliminar</button></>}</td>
          </tr>))}
        </tbody>
      </table></div>
    </section>
  );
}

export function Cierre({ datos }: { datos: Datos }) {
  const [fecha, setFecha] = useState(hoyBogota());
  const calc = useMemo(() => todosLosPagosCalculados(datos.prestamos, datos.pagosPorPrestamo), [datos]);
  const r = resumen(calc, datos.prestamos, datos.gastos, fecha, fecha);
  const pagosDia = calc.filter((c) => c.fecha === fecha && c.clase === 'Abono');
  return (
    <section>
      <div className="barra-fecha">
        <button onClick={() => setFecha(sumarDias(fecha, -1))}>‹</button>
        <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        <button onClick={() => setFecha(sumarDias(fecha, 1))}>›</button>
      </div>
      <div className="kpis">
        <div><span>Entró (cobros)</span><b className="verde">{cop(r.caja)}</b><small>{r.numPagos} pagos</small></div>
        <div><span>Salió en préstamos</span><b>{cop(r.prestado)}</b><small>{r.prestamosNuevos} préstamos</small></div>
        <div><span>Gastos</span><b>{cop(r.gastos)}</b><small>negocio {cop(r.gastosNegocio)}</small></div>
        <div><span>Neto del día</span><b className={r.neto < 0 ? 'rojo' : 'verde'}>{cop(r.neto)}</b><small>entró − préstamos − gastos</small></div>
      </div>
      <div className="panel">
        <h3>Cobros por medio de pago</h3>
        {Object.keys(r.porMedio).length === 0 ? <p className="sub">Sin cobros este día.</p> :
          <div className="tabla-scroll"><table className="tabla"><tbody>{Object.entries(r.porMedio).map(([m, v]) => <tr key={m}><td>{m}</td><td>{cop(v)}</td></tr>)}</tbody></table></div>}
        <p className="sub">De lo cobrado: capital {cop(r.capital)} · interés {cop(r.interes)}{r.excedente ? ` · excedente ${cop(r.excedente)}` : ''}.
          {r.cruces ? ` Cruces de reestructuración (sin efectivo): ${cop(r.cruces)}.` : ''}{r.ajustes ? ` Ajustes manuales: ${cop(r.ajustes)}.` : ''}</p>
      </div>
      <h3>Pagos del día</h3>
      <div className="tabla-scroll"><table className="tabla">
        <thead><tr><th>Cliente</th><th>Valor</th><th>Capital</th><th>Interés</th></tr></thead>
        <tbody>{pagosDia.map((c) => <tr key={c.id}><td>{c.prestamo.cliente}<small>{c.medio}</small></td><td>{cop(c.valor)}</td><td>{cop(c.capital)}</td><td>{cop(c.interes)}</td></tr>)}</tbody>
      </table></div>
    </section>
  );
}
