import { useMemo, useState } from 'react';
import { diasEntreCuotas, estadoPrestamo, valorCuota, valorFinal } from '../engine/calculos';
import { hoyBogota } from '../engine/fechas';
import type { Prestamo } from '../engine/types';
import { crearPrestamo, guardarCliente, registrarPago } from '../data/repo';
import { DIAS_COBRO } from '../engine/diasCobro';
import { cop, fechaCorta, type Datos } from './datos';
import { DetallePrestamo, frecuencia, textoAcuerdo, tipoFrecuencia } from './Clientes';

// Orden pedido por Adri: diarios, semanales, quincenales y mensuales; dentro de cada grupo por día de cobro (lunes a domingo).
const GRUPOS = ['Diario', 'Semanal', 'Quincenal', 'Mensual'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const rangoGrupo = (p: Prestamo) => { const i = GRUPOS.indexOf(tipoFrecuencia(p)); return i < 0 ? GRUPOS.length : i; };
const rangoDia = (p: Prestamo) => { if (tipoFrecuencia(p) === 'Diario') return 0; const d = p.diaCobro ?? ''; const i = DIAS.findIndex((x) => d.startsWith(x)); return i < 0 ? -1 : i; };

export function Prestamos({ datos }: { datos: Datos }) {
  const [nuevo, setNuevo] = useState(false);
  const [sel, setSel] = useState<Prestamo | null>(null);
  const [buscar, setBuscar] = useState('');
  const [asc, setAsc] = useState(true); // como el Excel: del más antiguo al más reciente
  const [orden, setOrden] = useState<'modalidad' | 'fecha'>('modalidad');
  const [solo, setSolo] = useState<'activos' | 'todos'>('activos');
  const hoy = hoyBogota();
  const filas = useMemo(() => datos.prestamos.map((p) => ({ p, e: estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], hoy) })), [datos, hoy]);
  if (sel) return <DetallePrestamo p={sel} datos={datos} volver={() => setSel(null)} />;
  if (nuevo) return <NuevoPrestamo datos={datos} cerrar={() => setNuevo(false)} />;
  const vis = filas
    .filter((x) => solo === 'todos' || x.e.activa)
    .filter((x) => !buscar || (x.p.cliente + ' ' + x.p.tarjeta + ' ' + (datos.clientes.get(x.p.clienteId)?.direccion ?? '')).toLowerCase().includes(buscar.toLowerCase()))
    .sort((a, b) => (orden === 'modalidad' ? rangoGrupo(a.p) - rangoGrupo(b.p) || rangoDia(a.p) - rangoDia(b.p) || frecuencia(a.p).localeCompare(frecuencia(b.p)) : 0)
      || (asc ? 1 : -1) * (a.p.fecha.localeCompare(b.p.fecha) || a.p.id.localeCompare(b.p.id)));
  return (
    <section>
      <button className="primario" onClick={() => setNuevo(true)}>+ Nuevo préstamo</button>
      <div className="filtros" style={{ marginTop: 10 }}>
        <input placeholder="Buscar cliente o dirección" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <select value={solo} onChange={(e) => setSolo(e.target.value as typeof solo)}><option value="activos">Solo activos</option><option value="todos">Todos</option></select>
        <select value={orden} onChange={(e) => setOrden(e.target.value as typeof orden)}><option value="modalidad">Ordenar por modalidad</option><option value="fecha">Ordenar por fecha</option></select>
      </div>
      <p className="sub">{vis.length} préstamos · capital {cop(vis.reduce((s, x) => s + x.p.capital, 0))} · saldo {cop(vis.reduce((s, x) => s + x.e.saldoTarjeta, 0))}. Toca una fila para ver, editar o eliminar.</p>
      <div className="scroll-x">
        <div className="tabla-scroll"><table className="tabla tabla-prestamos">
          <thead><tr>
            <th className="clic" onClick={() => setAsc(!asc)}>Fecha {asc ? '▲' : '▼'}</th><th>Cliente</th><th>Capital</th><th>Cuotas</th>
            <th>Interés</th><th>Meses</th><th>Modalidad</th><th>Valor cuota</th><th>Saldo</th><th>Estado</th>
          </tr></thead>
          <tbody>
            {vis.map(({ p, e }, i) => [
              orden === 'modalidad' && (i === 0 || tipoFrecuencia(vis[i - 1].p) !== tipoFrecuencia(p)) &&
                <tr key={'g' + p.id}><td colSpan={10} className="sep">{tipoFrecuencia(p)} · {vis.filter((x) => tipoFrecuencia(x.p) === tipoFrecuencia(p)).length}</td></tr>,
              <tr key={p.id} className="clic" onClick={() => setSel(p)}>
                <td title={fechaCorta(p.fecha)}>{fechaCorta(p.fecha).replace(/\/20(\d\d)$/, "/$1")}</td>
                <td>{p.cliente}{datos.clientes.get(p.clienteId)?.direccion && <small>{datos.clientes.get(p.clienteId)!.direccion}</small>}{p.tipo === 'Reestructuración' && <small>Reestructuración</small>}</td>
                <td>{cop(p.capital)}</td><td>{p.cuotas}</td><td>{(p.interes * 100).toFixed(1)}%</td><td>{p.meses}</td>
                <td>{frecuencia(p)}{p.acuerdo && <span className="tag-acuerdo" title={textoAcuerdo(p.acuerdo)}>Acuerdo</span>}</td><td>{cop(e.valorCuota)}</td><td>{cop(e.saldoTarjeta)}</td>
                <td><span className={`estado ${e.alerta.replace(' ', '-').toLowerCase()}`}>{e.alerta}</span></td>
              </tr>,
            ])}
          </tbody>
        </table></div>
      </div>
    </section>
  );
}

function NuevoPrestamo({ datos, cerrar }: { datos: Datos; cerrar: () => void }) {
  const clientes = useMemo(() => [...datos.clientes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre)), [datos]);
  const [f, setF] = useState({
    cliente: '', telefono: '', direccion: '', fecha: hoyBogota(), capital: '', interes: '20', meses: '1', cuotas: '4', diaCobro: '',
    reestructura: '', interesCapitalizado: '',
  });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const activosCliente = datos.prestamos.filter((p) => p.cliente.toUpperCase() === f.cliente.trim().toUpperCase()
    && estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], f.fecha).activa);
  const origen = datos.prestamos.find((p) => p.id === f.reestructura);
  const saldoOrigen = origen ? estadoPrestamo(origen, datos.pagosPorPrestamo.get(origen.id) ?? [], f.fecha).saldoTarjeta : 0;

  const borrador: Prestamo = {
    id: '', tarjeta: '', clienteId: '', cliente: f.cliente, fecha: f.fecha, capital: Number(f.capital) || 0,
    interes: (Number(f.interes) || 0) / 100, meses: Number(f.meses) || 0, cuotas: Number(f.cuotas) || 0, tipo: 'Nuevo',
  };

  async function guardar() {
    setError('');
    try {
      if (!f.cliente.trim()) throw new Error('Escribe el cliente');
      if (!(borrador.capital > 0) || !(borrador.cuotas > 0) || !(borrador.meses > 0)) throw new Error('Revisa capital, meses y cuotas');
      const id = f.cliente.trim().toUpperCase();
      let c = datos.clientes.get(id);
      if (!c || (f.telefono && f.telefono !== c.telefono) || (f.direccion && f.direccion !== c.direccion))
        c = await guardarCliente({ ...(c ?? {}), id, nombre: c?.nombre ?? f.cliente.trim(), telefono: f.telefono || c?.telefono, direccion: f.direccion || c?.direccion });
      const refin = origen ? Math.min(saldoOrigen, borrador.capital) : 0;
      const p = await crearPrestamo({
        ...borrador, clienteId: c.id, cliente: c.nombre, diaCobro: f.diaCobro || undefined,
        tipo: origen ? 'Reestructuración' : 'Nuevo', tarjetaOrigen: origen?.tarjeta,
        montoRefinanciado: refin || undefined, interesCapitalizado: Number(f.interesCapitalizado) || undefined,
      });
      if (origen && refin > 0) {
        // El saldo del préstamo viejo se cierra con un cruce: no es dinero recibido.
        await registrarPago({ prestamoId: origen.id, fecha: f.fecha, valor: refin, medio: 'Cruce', clase: 'Cruce reestructuración',
          nota: `Reestructuración a ${p.tarjeta}` }, true);
      }
      setOk(`Préstamo creado: ${p.tarjeta}`);
    } catch (e) { setError((e as Error).message); }
  }

  if (ok) return <section><p className="verde">{ok}</p><button className="primario" onClick={cerrar}>Volver a préstamos</button></section>;
  const z = diasEntreCuotas(borrador);
  return (
    <section className="form">
      <button className="link" onClick={cerrar}>‹ Volver</button>
      <h2>Nuevo préstamo</h2>
      <label className="campo">Cliente<input list="lista-clientes" value={f.cliente} onChange={set('cliente')} placeholder="Nombre del cliente" /></label>
      <datalist id="lista-clientes">{clientes.map((c) => <option key={c.id} value={c.nombre} />)}</datalist>
      {f.cliente.trim() && (() => {
        const existente = datos.clientes.get(f.cliente.trim().toUpperCase());
        return (
          <>
            <p className="sub">{existente ? 'Cliente registrado: si cambias el teléfono o la dirección, se actualiza su ficha.' : 'Cliente nuevo: se crea su ficha.'}</p>
            <label className="campo">Teléfono<input inputMode="tel" value={f.telefono} onChange={set('telefono')} placeholder={existente?.telefono ?? ''} /></label>
            <label className="campo">Dirección / zona<input value={f.direccion} onChange={set('direccion')} placeholder={existente?.direccion ?? ''} /></label>
          </>
        );
      })()}
      {activosCliente.length > 0 && <p className="aviso">Este cliente tiene {activosCliente.length} préstamo(s) activo(s).</p>}
      <div className="fila2">
        <label className="campo">Fecha<input type="date" value={f.fecha} onChange={set('fecha')} /></label>
        <label className="campo">Capital<input inputMode="numeric" value={f.capital} onChange={(e) => setF({ ...f, capital: e.target.value.replace(/\D/g, '') })} /></label>
      </div>
      <div className="fila3">
        <label className="campo">Interés % mes<input inputMode="decimal" value={f.interes} onChange={set('interes')} /></label>
        <label className="campo">Meses<input inputMode="decimal" value={f.meses} onChange={set('meses')} /></label>
        <label className="campo">Cuotas<input inputMode="numeric" value={f.cuotas} onChange={set('cuotas')} /></label>
      </div>
      <label className="campo">Días de cobro (opcional)
        <select value={f.diaCobro} onChange={set('diaCobro')}>
          <option value="">Según la frecuencia</option>
          {Object.keys(DIAS_COBRO).map((d) => <option key={d}>{d}</option>)}
        </select>
      </label>
      {activosCliente.length > 0 && (
        <label className="campo">¿Es una reestructuración? (cancela el préstamo anterior sin efectivo)
          <select value={f.reestructura} onChange={set('reestructura')}>
            <option value="">No, es un préstamo nuevo</option>
            {activosCliente.map((p) => <option key={p.id} value={p.id}>{p.tarjeta} · saldo {cop(estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], f.fecha).saldoTarjeta)}</option>)}
          </select>
        </label>
      )}
      {origen && (
        <>
          <label className="campo">Interés corrido que se suma al capital (no es ganancia hasta que se cobre)
            <input inputMode="numeric" value={f.interesCapitalizado} onChange={(e) => setF({ ...f, interesCapitalizado: e.target.value.replace(/\D/g, '') })} />
          </label>
          <p className="sub">Se cruzan {cop(Math.min(saldoOrigen, borrador.capital))} del préstamo anterior. Efectivo a entregar: {cop(Math.max(0, borrador.capital - saldoOrigen))}.{saldoOrigen > borrador.capital && ` En el préstamo anterior quedan ${cop(saldoOrigen - borrador.capital)}, que se registran como pago cuando el cliente los entregue.`}</p>
        </>
      )}
      {borrador.capital > 0 && (
        <div className="resumen">
          <div><span>Valor final</span><b>{cop(valorFinal(borrador))}</b></div>
          <div><span>Cuota</span><b>{cop(valorCuota(borrador))}</b></div>
          <div><span>Cada</span><b>{z ? `${z} días` : '—'}</b></div>
        </div>
      )}
      {error && <p className="rojo">{error}</p>}
      <button className="primario" onClick={guardar}>Crear préstamo</button>
    </section>
  );
}
