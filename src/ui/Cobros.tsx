import { useMemo, useState } from 'react';
import { cobrosDelDia, type ItemCobro } from '../engine/calculos';
import { hoyBogota, sumarDias } from '../engine/fechas';
import { cop, fechaCorta, type Datos } from './datos';
import { PagoSheet } from './PagoSheet';

const FILTROS = ['Para hoy', 'Atrasados', 'Pagados', 'Todos'] as const;
type Filtro = (typeof FILTROS)[number];
// Para hoy = le toca cuota hoy. Atrasados = no le toca hoy pero debe cuotas anteriores. Pagados = ya pagó algo hoy.
const grupo = (i: ItemCobro): Exclude<Filtro, 'Todos'> => (i.pagadoHoy > 0 ? 'Pagados' : i.cuotaHoy > 0 ? 'Para hoy' : 'Atrasados');
const ORDEN: Record<string, number> = { 'Para hoy': 0, Atrasados: 1, Pagados: 2 };

export function Cobros({ datos }: { datos: Datos }) {
  const [fecha, setFecha] = useState(hoyBogota());
  const [filtro, setFiltro] = useState<Filtro>('Para hoy');
  const [buscar, setBuscar] = useState('');
  const [zona, setZona] = useState('');
  const [abierto, setAbierto] = useState<ItemCobro | null>(null);

  const items = useMemo(() => cobrosDelDia(datos.prestamos, datos.pagosPorPrestamo, fecha), [datos, fecha]);
  const zonas = useMemo(
    () => [...new Set(items.map((i) => datos.clientes.get(i.prestamo.clienteId)?.direccion).filter(Boolean) as string[])].sort(),
    [items, datos.clientes]);

  const visibles = items
    .filter((i) => filtro === 'Todos' || grupo(i) === filtro)
    .filter((i) => !zona || datos.clientes.get(i.prestamo.clienteId)?.direccion === zona)
    .filter((i) => !buscar || i.prestamo.cliente.toLowerCase().includes(buscar.toLowerCase()))
    .sort((a, b) => ORDEN[grupo(a)] - ORDEN[grupo(b)] || a.prestamo.cliente.localeCompare(b.prestamo.cliente));

  const porCobrar = items.reduce((s, i) => s + i.cuotaHoy, 0);
  const atrasado = items.reduce((s, i) => s + i.atrasadoAntes, 0);
  const cobrado = items.reduce((s, i) => s + i.pagadoHoy, 0);
  const paraHoy = items.filter((i) => i.cuotaHoy > 0);
  const faltanHoy = paraHoy.filter((i) => i.pagadoHoy === 0).length;
  const total = (g: Filtro) => items.filter((i) => g === 'Todos' || grupo(i) === g)
    .reduce((s, i) => s + (g === 'Pagados' ? i.pagadoHoy : g === 'Para hoy' ? i.cuotaHoy : g === 'Atrasados' ? i.atrasadoAntes : 0), 0);

  return (
    <section>
      <div className="barra-fecha">
        <button onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior">‹</button>
        <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        <button onClick={() => setFecha(sumarDias(fecha, 1))} aria-label="Día siguiente">›</button>
        {fecha !== hoyBogota() && <button className="link" onClick={() => setFecha(hoyBogota())}>Hoy</button>}
      </div>

      <div className="kpis">
        <div className="clic" onClick={() => setFiltro('Para hoy')}><span>Pagos para hoy</span><b>{cop(porCobrar)}</b><small>{paraHoy.length} clientes · faltan {faltanHoy}</small></div>
        <div className="clic" onClick={() => setFiltro('Pagados')}><span>Cobrado hoy</span><b className="verde">{cop(cobrado)}</b><small>{items.filter((i) => i.pagadoHoy > 0).length} pagos</small></div>
        <div className="clic" onClick={() => setFiltro('Atrasados')}><span>Atrasado total</span><b className="rojo">{cop(atrasado)}</b><small>{items.filter((i) => i.atrasadoAntes > 0).length} clientes</small></div>
      </div>

      <div className="filtros">
        <input placeholder="Buscar cliente" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        {zonas.length > 1 && (
          <select value={zona} onChange={(e) => setZona(e.target.value)}>
            <option value="">Todas las zonas</option>
            {zonas.map((z) => <option key={z}>{z}</option>)}
          </select>
        )}
      </div>
      <div className="chips">
        {FILTROS.map((f) => (
          <button key={f} className={f === filtro ? 'chip on' : 'chip'} onClick={() => setFiltro(f)}>
            {f} <small>{f === 'Todos' ? items.length : items.filter((i) => grupo(i) === f).length}{f !== 'Todos' ? ` · ${cop(total(f))}` : ''}</small>
          </button>
        ))}
      </div>

      {visibles.length === 0 && <p className="vacio">{filtro === 'Para hoy' ? `A nadie le toca cuota el ${fechaCorta(fecha)}. Mira la pestaña Atrasados.` : `No hay cobros en esta lista para el ${fechaCorta(fecha)}.`}</p>}
      <ul className="lista">
        {visibles.map((i) => {
          const c = datos.clientes.get(i.prestamo.clienteId);
          return (
            <li key={i.prestamo.id} className={`item ${grupo(i) === 'Pagados' ? 'pagado' : grupo(i) === 'Para hoy' ? 'pendiente' : 'atrasado'}`} onClick={() => setAbierto(i)}>
              <div className="item-main">
                <b>{i.prestamo.cliente}{i.prestamo.acuerdo && <span className="tag-acuerdo">Acuerdo</span>}</b>
                <small>{[c?.direccion, c?.localidad].filter(Boolean).join(' · ') || i.prestamo.tarjeta}</small>
                {i.atrasadoAntes > 0 && <small className="rojo">Atrasado {cop(i.atrasadoAntes)} · {i.estado.cuotasAtrasadas} cuotas</small>}
              </div>
              <div className="item-val">
                {i.cuotaHoy > 0 ? <><small>Para hoy</small><b>{cop(i.cuotaHoy)}</b></> : <small className="gris">No le toca hoy</small>}
                {i.pagadoHoy > 0 ? <span className="estado pagado">Pagó {cop(i.pagadoHoy)}</span> : i.atrasadoAntes > 0 ? <span className="estado atrasado">Atrasado</span> : <span className="estado pendiente">Pendiente</span>}
              </div>
            </li>
          );
        })}
      </ul>
      {abierto && <PagoSheet item={abierto} fecha={fecha} datos={datos} onClose={() => setAbierto(null)} />}
    </section>
  );
}
