// Registrar pago, Cartera, Gastos y Cierre de caja.
import { useMemo, useState } from 'react';
import { estadoPrestamo, tocaCobrar, type ItemCobro } from '../engine/calculos';
import { hoyBogota, sumarDias } from '../engine/fechas';
import { resumen, todosLosPagosCalculados } from '../engine/reportes';
import { CATEGORIAS_GASTO, type Alerta } from '../engine/types';
import { anularGasto, registrarGasto } from '../data/repo';
import { cop, fechaCorta, type Datos } from './datos';
import { PagoSheet } from './PagoSheet';
import { DetallePrestamo } from './Clientes';
import type { Prestamo } from '../engine/types';

export function RegistrarPago({ datos }: { datos: Datos }) {
  const hoy = hoyBogota();
  const [q, setQ] = useState('');
  const [item, setItem] = useState<ItemCobro | null>(null);
  const activos = useMemo(() => datos.prestamos
    .map((p) => ({ p, e: estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], hoy) }))
    .filter((x) => x.e.activa), [datos, hoy]);
  const vis = q.trim().length < 1 ? [] : activos.filter((x) => (x.p.cliente + ' ' + x.p.tarjeta).toLowerCase().includes(q.toLowerCase())).slice(0, 30);
  function abrir(p: Prestamo) {
    const e = estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], sumarDias(hoy, -1));
    setItem({ prestamo: p, estado: e, pagadoHoy: 0, estadoCobro: 'Pendiente', atrasadoAntes: e.atraso,
      cuotaHoy: tocaCobrar(p, hoy) ? Math.min(e.valorCuota, e.saldoTarjeta) : 0 });
  }
  return (
    <section>
      <div className="filtros"><input autoFocus placeholder="Escribe el nombre del cliente" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {q && vis.length === 0 && <p className="vacio">No hay préstamos activos con ese nombre.</p>}
      {!q && <p className="sub">{activos.length} préstamos activos. Escribe parte del nombre para buscar.</p>}
      <ul className="lista">
        {vis.map(({ p, e }) => (
          <li key={p.id} className="item" onClick={() => abrir(p)}>
            <div className="item-main"><b>{p.cliente}</b><small>{p.tarjeta}</small>{e.atraso > 0 && <small className="rojo">Atrasado {cop(e.atraso)}</small>}</div>
            <div className="item-val"><b>{cop(e.saldoTarjeta)}</b><small>cuota {cop(e.valorCuota)}</small></div>
          </li>
        ))}
      </ul>
      {item && <PagoSheet item={item} fecha={hoy} datos={datos} onClose={() => { setItem(null); setQ(''); }} />}
    </section>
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
  async function guardar() {
    setError('');
    try { await registrarGasto({ ...f, valor: Number(f.valor) }); setF({ ...f, valor: '', concepto: '' }); }
    catch (e) { setError((e as Error).message); }
  }
  async function anular(id: string) { const m = prompt('Motivo de la anulación:'); if (m) await anularGasto(id, m); }
  const lista = datos.gastos.filter((g) => (g.fecha || '').startsWith(mes) || (!g.fecha && mes === 'sin')).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const meses = [...new Set(datos.gastos.map((g) => g.fecha ? g.fecha.slice(0, 7) : 'sin'))].sort().reverse();
  if (!meses.includes(hoyBogota().slice(0, 7))) meses.unshift(hoyBogota().slice(0, 7));
  const porCat = CATEGORIAS_GASTO.map((c) => ({ ...c, total: lista.filter((g) => !g.anulado && g.categoria === c.nombre).reduce((s, g) => s + g.valor, 0) }));
  return (
    <section>
      <div className="panel form">
        <h3>Nuevo gasto</h3>
        <div className="fila2">
          <label className="campo">Fecha<input type="date" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></label>
          <label className="campo">Valor<input inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value.replace(/\D/g, '') })} /></label>
        </div>
        <label className="campo">Concepto<input value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} /></label>
        <label className="campo">Categoría
          <select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
            {CATEGORIAS_GASTO.map((c) => <option key={c.nombre} value={c.nombre}>{c.nombre}{c.resta ? ' (resta en utilidad)' : ''}</option>)}
          </select>
        </label>
        {error && <p className="rojo">{error}</p>}
        <button className="primario" onClick={guardar}>Guardar gasto</button>
      </div>
      <div className="filtros" style={{ marginTop: 12 }}>
        <select value={mes} onChange={(e) => setMes(e.target.value)}>
          {meses.map((m) => <option key={m} value={m}>{m === 'sin' ? 'Sin fecha' : m.slice(5) + '/' + m.slice(0, 4)}</option>)}
        </select>
      </div>
      <div className="kpis">{porCat.filter((c) => c.total).map((c) => <div key={c.nombre}><span>{c.nombre}</span><b>{cop(c.total)}</b><small>{c.resta ? 'Resta en utilidad' : 'No resta'}</small></div>)}</div>
      <table className="tabla">
        <thead><tr><th>Fecha</th><th>Concepto</th><th>Valor</th><th></th></tr></thead>
        <tbody>{lista.map((g) => (
          <tr key={g.id} className={g.anulado ? 'anulado' : ''}>
            <td>{g.fecha ? fechaCorta(g.fecha) : 'Sin fecha'}</td><td style={{ textAlign: 'left' }}>{g.concepto}<small>{g.anulado ? `Anulado: ${g.motivoAnulacion}` : g.categoria}</small></td>
            <td>{cop(g.valor)}</td><td>{!g.anulado && <button className="link rojo" onClick={() => anular(g.id)}>Anular</button>}</td>
          </tr>))}
        </tbody>
      </table>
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
          <table className="tabla"><tbody>{Object.entries(r.porMedio).map(([m, v]) => <tr key={m}><td>{m}</td><td>{cop(v)}</td></tr>)}</tbody></table>}
        <p className="sub">De lo cobrado: capital {cop(r.capital)} · interés {cop(r.interes)}{r.excedente ? ` · excedente ${cop(r.excedente)}` : ''}.
          {r.cruces ? ` Cruces de reestructuración (sin efectivo): ${cop(r.cruces)}.` : ''}{r.ajustes ? ` Ajustes manuales: ${cop(r.ajustes)}.` : ''}</p>
      </div>
      <h3>Pagos del día</h3>
      <table className="tabla">
        <thead><tr><th>Cliente</th><th>Valor</th><th>Capital</th><th>Interés</th></tr></thead>
        <tbody>{pagosDia.map((c) => <tr key={c.id}><td>{c.prestamo.cliente}<small>{c.medio}</small></td><td>{cop(c.valor)}</td><td>{cop(c.capital)}</td><td>{cop(c.interes)}</td></tr>)}</tbody>
      </table>
    </section>
  );
}
