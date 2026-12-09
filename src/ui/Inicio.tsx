import { useMemo, useState } from 'react';
import { estadoPrestamo } from '../engine/calculos';
import { dineroEnCaja, finMes, historico, inicioMes, lunes, periodos, resumen, todosLosPagosCalculados, type Agrupacion } from '../engine/reportes';
import { hoyBogota, sumarDias } from '../engine/fechas';
import { cop, fechaCorta, type Datos } from './datos';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function corto(v: number) {
  if (v >= 1e6) return `$${(v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3)}k`;
  return `$${v}`;
}

const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function fechaLarga(f: string) {
  const [y, m, d] = f.split('-').map(Number);
  const dia = DIAS_L[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${d} de ${MESES_L[m - 1]} de ${y}`;
}

/** Variación frente al mismo tramo del mes anterior. malo = subir es malo (gastos). */
function Var({ a, b, mes, malo }: { a: number; b: number; mes: string; malo?: boolean }) {
  if (!b) return null;
  const v = Math.round(((a - b) / Math.abs(b)) * 100);
  const sube = v > 0;
  const bien = malo ? !sube : sube;
  return <em className={`var ${v === 0 ? '' : bien ? 'sube' : 'baja'}`}>{v === 0 ? '=' : sube ? '▲' : '▼'} {Math.abs(v)}% vs. {mes}</em>;
}

function Anillo({ t }: { t: { dia: number; atraso: number; vencido: number } }) {
  const total = t.dia + t.atraso + t.vencido || 1;
  const partes = [
    { k: 'Al día', v: t.dia, c: '#0e7c66' },
    { k: 'En atraso', v: t.atraso, c: '#f59e0b' },
    { k: 'Vencido', v: t.vencido, c: '#c0392b' },
  ];
  const R = 15.915; let acum = 0;
  return (
    <div className="panel anillo">
      <svg viewBox="0 0 42 42" aria-label="Cartera por estado">
        <circle cx="21" cy="21" r={R} fill="none" stroke="#eef2f5" strokeWidth="6" />
        {partes.map((p) => {
          const pct = (p.v / total) * 100;
          const el = <circle key={p.k} cx="21" cy="21" r={R} fill="none" stroke={p.c} strokeWidth="6" strokeDasharray={`${pct} ${100 - pct}`} strokeDashoffset={25 - acum} />;
          acum += pct; return el;
        })}
        <text x="21" y="20" textAnchor="middle" className="anillo-n">{Math.round((t.dia / total) * 100)}%</text>
        <text x="21" y="25.5" textAnchor="middle" className="anillo-t">al día</text>
      </svg>
      <ul>
        {partes.map((p) => (
          <li key={p.k}><i style={{ background: p.c }} /><span>{p.k}</span><b>{cop(p.v)}</b><em>{Math.round((p.v / total) * 100)}%</em></li>
        ))}
      </ul>
    </div>
  );
}

export function Inicio({ datos, ir }: { datos: Datos; ir: (v: string) => void }) {
  const hoy = hoyBogota();
  const [g, setG] = useState<Agrupacion>('dia');
  const calc = useMemo(() => todosLosPagosCalculados(datos.prestamos, datos.pagosPorPrestamo), [datos]);
  const h = useMemo(() => historico(datos.prestamos, datos.pagosPorPrestamo, datos.gastos, hoy), [datos, hoy]);
  const rHoy = resumen(calc, datos.prestamos, datos.gastos, hoy, hoy);
  const rSem = resumen(calc, datos.prestamos, datos.gastos, lunes(hoy), hoy);
  const rMes = resumen(calc, datos.prestamos, datos.gastos, inicioMes(hoy), hoy);
  const caja = dineroEnCaja(calc, datos.prestamos, datos.gastos, hoy);
  // Mismo tramo del mes anterior (del 1 al mismo día) para comparar
  const iniAnt = inicioMes(sumarDias(inicioMes(hoy), -1));
  const finAnt = (() => { const d = sumarDias(iniAnt, +hoy.slice(8, 10) - 1); const f = finMes(iniAnt); return d > f ? f : d; })();
  const rAnt = resumen(calc, datos.prestamos, datos.gastos, iniAnt, finAnt);
  const mesAnt = MESES_L[+iniAnt.slice(5, 7) - 1];
  const torta = useMemo(() => {
    const t = { dia: 0, atraso: 0, vencido: 0 };
    for (const p of datos.prestamos) {
      const e = estadoPrestamo(p, datos.pagosPorPrestamo.get(p.id) ?? [], hoy);
      if (!e.activa) continue;
      if (e.alerta === 'VENCIDO') t.vencido += e.saldoTarjeta; else if (e.alerta === 'EN ATRASO') t.atraso += e.saldoTarjeta; else t.dia += e.saldoTarjeta;
    }
    return t;
  }, [datos, hoy]);

  const desde = g === 'dia' ? sumarDias(hoy, -29) : g === 'semana' ? sumarDias(lunes(hoy), -7 * 11) : sumarDias(inicioMes(hoy), -330);
  const serie = periodos(desde, hoy, g).map(([a, b]) => {
    const r = resumen(calc, datos.prestamos, datos.gastos, a, b);
    return { a, capital: r.capital, interes: r.interes + r.excedente, caja: r.caja };
  });
  const primero = serie.findIndex((s) => s.caja > 0);
  const movil = typeof window !== 'undefined' && window.innerWidth < 720;
  let visibles = g !== 'dia' && primero > 0 ? serie.slice(primero) : serie;
  if (movil) visibles = visibles.slice(g === 'dia' ? -14 : -6);
  const max = Math.max(1, ...visibles.map((s) => s.caja));
  const totCap = visibles.reduce((t, s) => t + s.capital, 0);
  const totInt = visibles.reduce((t, s) => t + s.interes, 0);
  const totRec = totCap + totInt;
  const pct = (v: number, t: number) => (t > 0 ? Math.round((v / t) * 100) : 0);

  return (
    <section>
      <p className="saludo">{fechaLarga(hoy)}</p>

      <h2 className="seccion">Hoy y este mes</h2>
      <div className="kpis">
        <div><span>Recaudo hoy</span><b className="verde">{cop(rHoy.caja)}</b><small>{rHoy.numPagos} pagos</small></div>
        <div><span>Esta semana</span><b>{cop(rSem.caja)}</b><small>desde {fechaCorta(lunes(hoy))}</small></div>
        <div><span>Este mes</span><b>{cop(rMes.caja)}</b><Var a={rMes.caja} b={rAnt.caja} mes={mesAnt} /><small>interés {cop(rMes.interes)}</small></div>
        <div><span>Utilidad del mes</span><b className={rMes.utilidad < 0 ? 'rojo' : ''}>{cop(rMes.utilidad)}</b><Var a={rMes.utilidad} b={rAnt.utilidad} mes={mesAnt} /><small>después de todos los gastos</small></div>
      </div>

      <h2 className="seccion">Cartera</h2>
      <div className="cartera-fila">
        <div className="kpis kpis-3">
          <div className="clic" onClick={() => ir('cartera')}><span>Por cobrar (cartera)</span><b>{cop(h.cartera)}</b><small>{h.activos} préstamos activos</small></div>
          <div><span>Capital en la calle</span><b>{cop(h.capitalPendiente)}</b><small>intereses por cobrar {cop(h.cartera - h.capitalPendiente)}</small></div>
          <div className="clic" onClick={() => ir('cartera')}><span>Cuotas atrasadas</span><b className="rojo">{cop(h.atraso)}</b><small>{h.enAtraso} préstamos · vencido {cop(h.vencido)}</small></div>
        </div>
        <Anillo t={torta} />
      </div>

      <h2 className="seccion">Caja y gastos</h2>
      <div className="kpis kpis-5">
        <div><span>Dinero en caja</span><b className={caja < 0 ? 'rojo' : 'verde'}>{cop(caja)}</b><small>este mes {cop(rMes.neto)}</small></div>
        <div><span>Utilidad histórica</span><b className={h.utilidad < 0 ? 'rojo' : ''}>{cop(h.utilidad)}</b><small>intereses {cop(h.interes)}</small></div>
        <div className="clic" onClick={() => ir('gastos')}><span>Gastos del mes</span><b>{cop(rMes.gastos)}</b><Var a={rMes.gastos} b={rAnt.gastos} mes={mesAnt} malo /><small>del negocio {cop(rMes.gastosNegocio)}</small></div>
        <div className="clic" onClick={() => ir('gastos')}><span>Gastos totales</span><b>{cop(h.gastosTodos)}</b><small>del negocio {cop(h.gastosNegocio)}</small></div>
        <div><span>Prestado este mes</span><b>{cop(rMes.prestado)}</b><small>{rMes.prestamosNuevos} préstamos</small></div>
      </div>

      <h2 className="seccion">Recaudo</h2>
      <div className="panel">
        <div className="panel-top">
          <h3>Capital e interés cobrados</h3>
          <div className="seg">
            {(['dia', 'semana', 'mes'] as const).map((x) => (
              <button key={x} className={g === x ? 'on' : ''} onClick={() => setG(x)}>{x === 'dia' ? 'Día' : x === 'semana' ? 'Semana' : 'Mes'}</button>
            ))}
          </div>
        </div>
        <div className="resumen-graf">
          <div><span>Recaudo del período</span><b>{cop(totRec)}</b></div>
          <div><span><i className="cap" />Capital</span><b>{cop(totCap)}</b><em>{pct(totCap, totRec)}%</em></div>
          <div><span><i className="int" />Interés</span><b>{cop(totInt)}</b><em>{pct(totInt, totRec)}%</em></div>
        </div>
        <div className={`grafico g3d g-${g}`} role="img" aria-label="Recaudo por período: capital e interés">
          {visibles.map((s) => {
            const pi = pct(s.interes, s.caja);
            return (
              <div key={s.a} className="barra" title={`${fechaCorta(s.a)}: ${cop(s.caja)} · capital ${cop(s.capital)} (${100 - pi}%) · interés ${cop(s.interes)} (${pi}%)`}>
                {s.caja > 0 && <span className="etq"><b>{corto(s.caja)}</b>{pi > 0 && <em>{pi}% int.</em>}</span>}
                {s.caja > 0 && <div className={`pila ${s.interes > 0 ? 'tope-int' : ''}`} style={{ height: `${(s.caja / max) * 82}%` }}>
                  {s.interes > 0 && <div className="int" style={{ flex: s.interes }} />}
                  {s.capital > 0 && <div className="cap" style={{ flex: s.capital }} />}
                </div>}
                <small>{g === 'mes' ? MESES[+s.a.slice(5, 7) - 1] + ' ' + s.a.slice(2, 4) : s.a.slice(8, 10) + (g === 'semana' ? '/' + s.a.slice(5, 7) : '')}</small>
              </div>
            );
          })}
        </div>
        <p className="leyenda"><i className="cap" /> Capital recuperado <i className="int" /> Interés cobrado</p>
        <p className="nota-graf">El porcentaje sobre cada barra es la parte del recaudo que fue interés.</p>
      </div>
    </section>
  );
}
