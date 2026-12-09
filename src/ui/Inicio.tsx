import { useMemo, useState } from 'react';
import { dineroEnCaja, historico, inicioMes, lunes, periodos, resumen, todosLosPagosCalculados, type Agrupacion } from '../engine/reportes';
import { hoyBogota, sumarDias } from '../engine/fechas';
import { cop, fechaCorta, type Datos } from './datos';

export function Inicio({ datos, ir }: { datos: Datos; ir: (v: string) => void }) {
  const hoy = hoyBogota();
  const [g, setG] = useState<Agrupacion>('dia');
  const calc = useMemo(() => todosLosPagosCalculados(datos.prestamos, datos.pagosPorPrestamo), [datos]);
  const h = useMemo(() => historico(datos.prestamos, datos.pagosPorPrestamo, datos.gastos, hoy), [datos, hoy]);
  const rHoy = resumen(calc, datos.prestamos, datos.gastos, hoy, hoy);
  const rSem = resumen(calc, datos.prestamos, datos.gastos, lunes(hoy), hoy);
  const rMes = resumen(calc, datos.prestamos, datos.gastos, inicioMes(hoy), hoy);
  const caja = dineroEnCaja(calc, datos.prestamos, datos.gastos, hoy);

  const desde = g === 'dia' ? sumarDias(hoy, -29) : g === 'semana' ? sumarDias(lunes(hoy), -7 * 11) : sumarDias(inicioMes(hoy), -330);
  const serie = periodos(desde, hoy, g).map(([a, b]) => {
    const r = resumen(calc, datos.prestamos, datos.gastos, a, b);
    return { a, capital: r.capital, interes: r.interes + r.excedente, caja: r.caja };
  });
  const max = Math.max(1, ...serie.map((s) => s.caja));

  return (
    <section>
      <div className="kpis">
        <div><span>Recaudo hoy</span><b className="verde">{cop(rHoy.caja)}</b><small>{rHoy.numPagos} pagos</small></div>
        <div><span>Esta semana</span><b>{cop(rSem.caja)}</b><small>desde {fechaCorta(lunes(hoy))}</small></div>
        <div><span>Este mes</span><b>{cop(rMes.caja)}</b><small>interés {cop(rMes.interes)}</small></div>
        <div><span>Utilidad del mes</span><b>{cop(rMes.utilidad)}</b><small>después de gastos del negocio</small></div>
      </div>
      <div className="kpis">
        <div className="clic" onClick={() => ir('cartera')}><span>Por cobrar (cartera)</span><b>{cop(h.cartera)}</b><small>{h.activos} préstamos activos</small></div>
        <div><span>Capital en la calle</span><b>{cop(h.capitalPendiente)}</b><small>intereses por cobrar {cop(h.cartera - h.capitalPendiente)}</small></div>
        <div className="clic" onClick={() => ir('cartera')}><span>Cuotas atrasadas</span><b className="rojo">{cop(h.atraso)}</b><small>{h.enAtraso} préstamos · vencido {cop(h.vencido)}</small></div>
        <div><span>Utilidad histórica</span><b>{cop(h.utilidad)}</b><small>intereses {cop(h.interes)}</small></div>
      </div>
      <div className="kpis">
        <div className="clic" onClick={() => ir('gastos')}><span>Gastos del mes</span><b>{cop(rMes.gastos)}</b><small>del negocio {cop(rMes.gastosNegocio)}</small></div>
        <div className="clic" onClick={() => ir('gastos')}><span>Gastos totales</span><b>{cop(h.gastosTodos)}</b><small>del negocio {cop(h.gastosNegocio)}</small></div>
        <div><span>Dinero en caja</span><b className={caja < 0 ? 'rojo' : 'verde'}>{cop(caja)}</b><small>este mes {cop(rMes.neto)}</small></div>
        <div><span>Prestado este mes</span><b>{cop(rMes.prestado)}</b><small>{rMes.prestamosNuevos} préstamos</small></div>
      </div>

      <div className="panel">
        <div className="panel-top">
          <h3>Recaudo</h3>
          <div className="seg">
            {(['dia', 'semana', 'mes'] as const).map((x) => (
              <button key={x} className={g === x ? 'on' : ''} onClick={() => setG(x)}>{x === 'dia' ? 'Día' : x === 'semana' ? 'Semana' : 'Mes'}</button>
            ))}
          </div>
        </div>
        <div className="grafico" role="img" aria-label="Recaudo por período: capital e interés">
          {serie.map((s) => (
            <div key={s.a} className="barra" title={`${fechaCorta(s.a)}: ${cop(s.caja)} (capital ${cop(s.capital)}, interés ${cop(s.interes)})`}>
              <div className="pila" style={{ height: `${(s.caja / max) * 100}%` }}>
                <div className="int" style={{ flex: s.interes }} />
                <div className="cap" style={{ flex: s.capital }} />
              </div>
              <small>{g === 'mes' ? s.a.slice(5, 7) + '/' + s.a.slice(2, 4) : s.a.slice(8, 10) + (g === 'semana' ? '/' + s.a.slice(5, 7) : '')}</small>
            </div>
          ))}
        </div>
        <p className="leyenda"><i className="cap" /> Capital recuperado <i className="int" /> Interés cobrado</p>
      </div>
    </section>
  );
}
