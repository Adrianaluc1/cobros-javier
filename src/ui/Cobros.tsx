import { useMemo, useState } from 'react';
import { cobrosDelDia, type ItemCobro } from '../engine/calculos';
import { hoyBogota, sumarDias } from '../engine/fechas';
import { cop, fechaCorta, type Datos } from './datos';
import { PagoSheet } from './PagoSheet';

const FILTROS = ['Todos', 'Pendiente', 'Atrasado', 'Abono parcial', 'Pagado'] as const;
const ORDEN: Record<ItemCobro['estadoCobro'], number> = { Atrasado: 0, Pendiente: 1, 'Abono parcial': 2, Pagado: 3 };

export function Cobros({ datos }: { datos: Datos }) {
  const [fecha, setFecha] = useState(hoyBogota());
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>('Todos');
  const [buscar, setBuscar] = useState('');
  const [zona, setZona] = useState('');
  const [abierto, setAbierto] = useState<ItemCobro | null>(null);

  const items = useMemo(() => cobrosDelDia(datos.prestamos, datos.pagosPorPrestamo, fecha), [datos, fecha]);
  const zonas = useMemo(
    () => [...new Set(items.map((i) => datos.clientes.get(i.prestamo.clienteId)?.direccion).filter(Boolean) as string[])].sort(),
    [items, datos.clientes]);

  const visibles = items
    .filter((i) => filtro === 'Todos' || i.estadoCobro === filtro)
    .filter((i) => !zona || datos.clientes.get(i.prestamo.clienteId)?.direccion === zona)
    .filter((i) => !buscar || i.prestamo.cliente.toLowerCase().includes(buscar.toLowerCase()))
    .sort((a, b) => ORDEN[a.estadoCobro] - ORDEN[b.estadoCobro] || b.atrasadoAntes - a.atrasadoAntes || a.prestamo.cliente.localeCompare(b.prestamo.cliente));

  const porCobrar = items.reduce((s, i) => s + i.cuotaHoy, 0);
  const atrasado = items.reduce((s, i) => s + i.atrasadoAntes, 0);
  const cobrado = items.reduce((s, i) => s + i.pagadoHoy, 0);
  const pendientes = items.filter((i) => i.estadoCobro !== 'Pagado').length;

  return (
    <section>
      <div className="barra-fecha">
        <button onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior">‹</button>
        <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        <button onClick={() => setFecha(sumarDias(fecha, 1))} aria-label="Día siguiente">›</button>
        {fecha !== hoyBogota() && <button className="link" onClick={() => setFecha(hoyBogota())}>Hoy</button>}
      </div>

      <div className="kpis">
        <div><span>Cuotas de hoy</span><b>{cop(porCobrar)}</b></div>
        <div><span>Atrasado</span><b className="rojo">{cop(atrasado)}</b></div>
        <div><span>Cobrado</span><b className="verde">{cop(cobrado)}</b></div>
        <div><span>Faltan</span><b>{pendientes} de {items.length}</b></div>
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
            {f} {f !== 'Todos' && <small>{items.filter((i) => i.estadoCobro === f).length}</small>}
          </button>
        ))}
      </div>

      {items.length === 0 && <p className="vacio">No hay cobros para el {fechaCorta(fecha)}.</p>}
      <ul className="lista">
        {visibles.map((i) => {
          const c = datos.clientes.get(i.prestamo.clienteId);
          return (
            <li key={i.prestamo.id} className={`item ${i.estadoCobro.replace(' ', '-').toLowerCase()}`} onClick={() => setAbierto(i)}>
              <div className="item-main">
                <b>{i.prestamo.cliente}</b>
                <small>{[c?.direccion, c?.localidad].filter(Boolean).join(' · ') || i.prestamo.tarjeta}</small>
                {i.atrasadoAntes > 0 && <small className="rojo">Atrasado {cop(i.atrasadoAntes)} · {i.estado.cuotasAtrasadas} cuotas</small>}
              </div>
              <div className="item-val">
                <b>{cop(i.cuotaHoy || i.atrasadoAntes)}</b>
                <span className={`estado ${i.estadoCobro.replace(' ', '-').toLowerCase()}`}>{i.estadoCobro}</span>
                {i.pagadoHoy > 0 && <small className="verde">Pagó {cop(i.pagadoHoy)}</small>}
              </div>
            </li>
          );
        })}
      </ul>
      {abierto && <PagoSheet item={abierto} fecha={fecha} datos={datos} onClose={() => setAbierto(null)} />}
    </section>
  );
}
