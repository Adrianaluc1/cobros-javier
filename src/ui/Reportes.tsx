import { useMemo, useState } from 'react';
import writeXlsxFile from 'write-excel-file/browser';
import { estadoPrestamo } from '../engine/calculos';
import { hoyBogota } from '../engine/fechas';
import { dineroEnCaja, inicioMes, periodos, primeraFecha, resumen, todosLosPagosCalculados, type Agrupacion } from '../engine/reportes';
import { sumarDias } from '../engine/fechas';
import { cop, fechaCorta, type Datos } from './datos';

export function Reportes({ datos }: { datos: Datos }) {
  const hoy = hoyBogota();
  const primera = useMemo(() => primeraFecha(datos.prestamos, datos.pagos, datos.gastos, hoy), [datos, hoy]);
  const [desde, setDesde] = useState(inicioMes(hoy));
  const [hasta, setHasta] = useState(hoy);
  const [g, setG] = useState<Agrupacion>('dia');
  const calc = useMemo(() => todosLosPagosCalculados(datos.prestamos, datos.pagosPorPrestamo), [datos]);
  const filas = periodos(desde, hasta, g).map(([a, b]) => resumen(calc, datos.prestamos, datos.gastos, a, b));
  const total = resumen(calc, datos.prestamos, datos.gastos, desde, hasta);
  const cajaInicial = dineroEnCaja(calc, datos.prestamos, datos.gastos, sumarDias(desde, -1));
  const cajaFinal = cajaInicial + total.neto;
  let a = cajaInicial;
  const conAcum = filas.map((r) => ({ r, acum: (a += r.neto) }));
  const etiqueta = (a: string, b: string) => (a === b ? fechaCorta(a) : `${fechaCorta(a)} – ${fechaCorta(b)}`);

  async function exportar() {
    const enc = ['Período', 'Pagos', 'Recaudo', 'Capital', 'Interés', 'Excedente', 'Utilidad', 'Prestado', 'Gastos', 'Gastos negocio', 'Dinero en caja'].map((v) => ({ value: v, fontWeight: 'bold' as const }));
    const fmt = '#,##0';
    const fila = (r: (typeof filas)[number], et: string) => [et, r.numPagos, r.caja, r.capital, r.interes, r.excedente, r.utilidad, r.prestado, r.gastos, r.gastosNegocio, r.neto]
      .map((v, i) => (i === 0 ? { value: String(v) } : { value: Math.round(Number(v)), format: i === 1 ? '0' : fmt }));
    const cartera = datos.prestamos.map((p) => ({ p, e: estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], hoy) })).filter((x) => x.e.activa);
    const encC = ['Cliente', 'Tarjeta', 'Fecha', 'Capital', 'Valor final', 'Saldo', 'Saldo capital', 'Atraso', 'Estado'].map((v) => ({ value: v, fontWeight: 'bold' as const }));
    await writeXlsxFile([
      { sheet: 'Resumen', data: [enc, ...filas.map((r) => fila(r, etiqueta(r.desde, r.hasta))), fila(total, 'TOTAL')], columns: [{ width: 26 }, ...Array(10).fill({ width: 14 })] },
      { sheet: 'Cartera', data: [encC, ...cartera.map(({ p, e }) => [p.cliente, p.tarjeta, fechaCorta(p.fecha), p.capital, e.valorFinal, e.saldoTarjeta, e.saldoCapital, e.atraso, e.alerta]
        .map((v) => (typeof v === 'number' ? { value: Math.round(v), format: fmt } : { value: v })))], columns: [{ width: 26 }, { width: 30 }, ...Array(7).fill({ width: 14 })] },
    ]).toFile(`reporte-cobros-${desde}-a-${hasta}.xlsx`);
  }

  return (
    <section>
      <div className="filtros">
        <label className="campo">Desde<input type="date" value={desde} min={primera} onChange={(e) => e.target.value && setDesde(e.target.value)} /></label>
        <label className="campo">Hasta<input type="date" value={hasta} onChange={(e) => e.target.value && setHasta(e.target.value)} /></label>
      </div>
      <div className="seg" style={{ marginBottom: 10 }}>
        <button onClick={() => { setDesde(inicioMes(hoy)); setHasta(hoy); }}>Este mes</button>
        <button onClick={() => { setDesde(hoy.slice(0, 4) + '-01-01'); setHasta(hoy); setG('mes'); }}>Este año</button>
        <button onClick={() => { setDesde(primera); setHasta(hoy); setG('mes'); }}>Todo</button>
      </div>
      <div className="seg" style={{ marginBottom: 10 }}>
        {(['dia', 'semana', 'mes'] as const).map((x) => <button key={x} className={g === x ? 'on' : ''} onClick={() => setG(x)}>{x === 'dia' ? 'Diario' : x === 'semana' ? 'Semanal' : 'Mensual'}</button>)}
      </div>
      <div className="kpis">
        <div><span>Recaudo</span><b className="verde">{cop(total.caja)}</b><small>{total.numPagos} pagos</small></div>
        <div><span>Interés cobrado</span><b>{cop(total.interes + total.excedente)}</b><small>capital {cop(total.capital)}</small></div>
        <div><span>Prestado</span><b>{cop(total.prestado)}</b><small>{total.prestamosNuevos} préstamos</small></div>
        <div><span>Utilidad</span><b>{cop(total.utilidad)}</b><small>intereses + excedentes cobrados</small></div>
        <div><span>Gastos (todos)</span><b>{cop(total.gastos)}</b><small>negocio {cop(total.gastosNegocio)}</small></div>
        <div><span>Dinero en caja del período</span><b className={total.neto < 0 ? 'rojo' : 'verde'}>{cop(total.neto)}</b><small>{total.capitalInicial > 0 ? `ingresos de apertura ${cop(total.capitalInicial)} + ` : ''}recaudo − prestado − gastos</small></div>
        <div><span>Caja acumulada al {fechaCorta(hasta)}</span><b className={cajaFinal < 0 ? 'rojo' : 'verde'}>{cop(cajaFinal)}</b><small>todo el histórico, igual al Excel</small></div>
      </div>
      <button className="secundario" onClick={exportar}>Exportar a Excel</button>
      <div className="scroll-x">
        <div className="tabla-scroll"><table className="tabla">
          <thead><tr><th>Período</th><th>Recaudo</th><th>Capital</th><th>Utilidad (interés)</th><th>Prestado</th><th>Gastos</th><th>Dinero en caja</th><th>Caja acumulada</th></tr></thead>
          <tbody>
            <tr><td>Saldo antes del {fechaCorta(desde)}<small>ajustes de apertura del Excel</small></td><td colSpan={6}></td><td className={cajaInicial < 0 ? 'rojo' : ''}>{cop(cajaInicial)}</td></tr>
            {conAcum.filter(({ r }) => r.caja || r.prestado || r.gastos || r.capitalInicial).map(({ r, acum }) => (
              <tr key={r.desde}><td>{etiqueta(r.desde, r.hasta)}<small>{r.numPagos} pagos</small></td><td>{cop(r.caja)}</td><td>{cop(r.capital)}</td>
                <td>{cop(r.utilidad)}</td><td>{cop(r.prestado)}</td><td>{cop(r.gastos)}</td>
                <td className={r.neto < 0 ? 'rojo' : 'verde'}>{cop(r.neto)}{r.capitalInicial > 0 && <small>incluye ingreso de apertura {cop(r.capitalInicial)}</small>}</td><td className={acum < 0 ? 'rojo' : ''}>{cop(acum)}</td></tr>
            ))}
            <tr className="total"><td>Total</td><td>{cop(total.caja)}</td><td>{cop(total.capital)}</td><td>{cop(total.utilidad)}</td>
              <td>{cop(total.prestado)}</td><td>{cop(total.gastos)}</td><td className={total.neto < 0 ? 'rojo' : 'verde'}>{cop(total.neto)}</td><td className={cajaFinal < 0 ? 'rojo' : ''}>{cop(cajaFinal)}</td></tr>
          </tbody>
        </table></div>
      </div>
      <p className="sub">Recaudo = dinero recibido (sin cruces de reestructuración ni ajustes). Utilidad = intereses + excedentes cobrados (los gastos no la afectan). Dinero en caja = recaudo − préstamos entregados − todos los gastos del período: ahí es donde se descuentan los gastos para ver el dinero real. Caja acumulada = dinero en caja total a esa fecha. Los abonos anteriores al 15/10/2026 no tienen fecha en el Excel: cada uno se ubica en la fecha en que terminó su préstamo (nunca después del 14/10/2026), por eso esos meses muestran recaudo con 0 pagos registrados.</p>
    </section>
  );
}
