import { useMemo, useState } from 'react';
import { calcularPagos, estadoPrestamo, tocaCobrar, type ItemCobro } from '../engine/calculos';
import { hoyBogota } from '../engine/fechas';
import type { Prestamo } from '../engine/types';
import { anularPago } from '../data/repo';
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
            <div className="item-main"><b>{p.cliente}</b><small>{p.tarjeta}</small></div>
            <div className="item-val"><b>{cop(e.saldoTarjeta)}</b><span className={`estado ${e.alerta.replace(' ', '-').toLowerCase()}`}>{e.alerta}</span></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DetallePrestamo({ p, datos, volver }: { p: Prestamo; datos: Datos; volver: () => void }) {
  const hoy = hoyBogota();
  const pagos = datos.pagosPorPrestamo.get(p.id) ?? [];
  const e = estadoPrestamo(p, pagos, hoy);
  const calc = calcularPagos(p, pagos);
  const anulados = pagos.filter((g) => g.anulado);
  const c = datos.clientes.get(p.clienteId);
  const [pagar, setPagar] = useState(false);
  const item: ItemCobro = {
    prestamo: p, estado: e, pagadoHoy: 0, estadoCobro: 'Pendiente',
    cuotaHoy: tocaCobrar(p, hoy) ? Math.min(e.valorCuota, e.saldoTarjeta) : 0, atrasadoAntes: e.atraso,
  };
  async function anular(id: string) {
    const motivo = prompt('Motivo de la anulación (queda en el historial):');
    if (motivo) await anularPago(id, motivo);
  }
  return (
    <section>
      <button className="link" onClick={volver}>‹ Volver</button>
      <h2>{p.cliente}</h2>
      <p className="sub">{[c?.telefono, c?.direccion, c?.localidad].filter(Boolean).join(' · ')}</p>
      <div className="kpis">
        <div><span>Prestado</span><b>{cop(p.capital)}</b><small>{fechaCorta(p.fecha)}</small></div>
        <div><span>Valor final</span><b>{cop(e.valorFinal)}</b><small>{p.cuotas} cuotas de {cop(e.valorCuota)}</small></div>
        <div><span>Saldo</span><b>{cop(e.saldoTarjeta)}</b><small>Capital {cop(e.saldoCapital)}</small></div>
        <div><span>Estado</span><b className={e.atraso ? 'rojo' : ''}>{e.alerta}</b><small>{e.atraso ? `Atrasado ${cop(e.atraso)}` : `Vence ${fechaCorta(e.fechaTerminacion)}`}</small></div>
      </div>
      {p.abonosSinFecha ? <p className="sub">Incluye {cop(p.abonosSinFecha)} de abonos anteriores sin fecha (saldo de apertura del Excel).</p> : null}
      {e.activa && <button className="primario" onClick={() => setPagar(true)}>Registrar pago</button>}
      <h3>Pagos</h3>
      <table className="tabla">
        <thead><tr><th>Fecha</th><th>Valor</th><th>Capital</th><th>Interés</th><th></th></tr></thead>
        <tbody>
          {[...calc].reverse().map((g) => (
            <tr key={g.id}>
              <td>{fechaCorta(g.fecha)}<small>{g.clase !== 'Abono' ? g.clase : g.medio}</small></td>
              <td>{cop(g.valor)}</td><td>{cop(g.capital)}</td><td>{cop(g.interes)}</td>
              <td><button className="link rojo" onClick={() => anular(g.id)}>Anular</button></td>
            </tr>
          ))}
          {anulados.map((g) => (
            <tr key={g.id} className="anulado"><td>{fechaCorta(g.fecha)}</td><td>{cop(g.valor)}</td><td colSpan={3}>Anulado: {g.motivoAnulacion}</td></tr>
          ))}
        </tbody>
      </table>
      {pagar && <PagoSheet item={item} fecha={hoy} datos={datos} onClose={() => setPagar(false)} />}
    </section>
  );
}
