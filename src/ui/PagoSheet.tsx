import { useState } from 'react';
import { estadoPrestamo, repartir, type ItemCobro } from '../engine/calculos';
import type { Pago } from '../engine/types';
import { registrarPago } from '../data/repo';
import { cop, type Datos } from './datos';
import { Recibo } from './Recibo';

const MEDIOS = ['Efectivo', 'Nequi', 'Transferencia', 'Daviplata'];

export function PagoSheet({ item, fecha, datos, onClose }: { item: ItemCobro; fecha: string; datos: Datos; onClose: () => void }) {
  const p = item.prestamo;
  const pagos = datos.pagosPorPrestamo.get(p.id) ?? [];
  const est = estadoPrestamo(p, pagos, fecha);
  const sugeridos = [
    { t: 'Cuota', v: Math.min(item.cuotaHoy || est.valorCuota, est.saldoTarjeta) },
    ...(item.atrasadoAntes > 0 ? [{ t: 'Cuota + atrasado', v: Math.min(item.cuotaHoy + item.atrasadoAntes, est.saldoTarjeta) }] : []),
    { t: 'Saldo total', v: est.saldoTarjeta },
  ].filter((s, i, a) => s.v > 0 && a.findIndex((x) => x.v === s.v) === i);

  const [valor, setValor] = useState<number>(sugeridos[0]?.v ?? 0);
  const [texto, setTexto] = useState(String(Math.round(sugeridos[0]?.v ?? 0)));
  const [medio, setMedio] = useState('Efectivo');
  const [nota, setNota] = useState('');
  const [dup, setDup] = useState(false);
  const [error, setError] = useState('');
  const [guardado, setGuardado] = useState<Pago | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const rep = repartir(p, est.abonosTotal, valor || 0);
  const cliente = datos.clientes.get(p.clienteId);

  async function guardar(forzar = false) {
    setError(''); setOcupado(true);
    try {
      const r = await registrarPago({ prestamoId: p.id, fecha, valor, medio, nota: nota || undefined }, forzar);
      if (r === 'duplicado') setDup(true);
      else setGuardado(r);
    } catch (e) { setError((e as Error).message); }
    finally { setOcupado(false); }
  }

  if (guardado) {
    const despues = estadoPrestamo(p, [...pagos.filter((g) => g.id !== guardado.id), guardado], fecha);
    return <Recibo pago={guardado} prestamo={p} cliente={cliente} saldo={despues.saldoTarjeta} onClose={onClose} />;
  }

  return (
    <div className="hoja-fondo" onClick={onClose}>
      <div className="hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Registrar pago">
        <header>
          <div><b>{p.cliente}</b><small>{p.tarjeta}</small></div>
          <button className="cerrar" onClick={onClose} aria-label="Cerrar">×</button>
        </header>
        <div className="resumen">
          <div><span>Saldo</span><b>{cop(est.saldoTarjeta)}</b></div>
          <div><span>Cuota</span><b>{cop(est.valorCuota)}</b></div>
          <div><span>Atrasado</span><b className={item.atrasadoAntes ? 'rojo' : ''}>{cop(item.atrasadoAntes)}</b></div>
        </div>
        {item.atrasadoAntes > 0 && <p className="aviso">El pago se aplica primero a lo atrasado.</p>}

        <div className="chips">
          {sugeridos.map((s) => (
            <button key={s.t} className={valor === s.v ? 'chip on' : 'chip'} onClick={() => { setValor(s.v); setTexto(String(Math.round(s.v))); setDup(false); }}>
              {s.t}<small>{cop(s.v)}</small>
            </button>
          ))}
        </div>
        <label className="campo-valor">
          <span>Valor recibido</span>
          <input inputMode="numeric" value={texto}
            onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); setTexto(d); setValor(Number(d)); setDup(false); }} />
        </label>
        <div className="chips">
          {MEDIOS.map((m) => <button key={m} className={medio === m ? 'chip on' : 'chip'} onClick={() => setMedio(m)}>{m}</button>)}
        </div>
        <input className="nota" placeholder="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} />

        {valor > 0 && (
          <p className="reparto">Capital {cop(rep.capital)} · Interés {cop(rep.interes)}{rep.excedente > 0 && <> · <span className="rojo">Excedente {cop(rep.excedente)}</span></>}</p>
        )}
        {dup && (
          <div className="alerta-dup">
            Ya hay un pago de {cop(valor)} para este préstamo hoy. ¿Es otro pago distinto?
            <button onClick={() => guardar(true)} disabled={ocupado}>Sí, registrar otro</button>
          </div>
        )}
        {error && <p className="rojo">{error}</p>}
        {!dup && <button className="primario" disabled={!(valor > 0) || ocupado} onClick={() => guardar()}>Registrar {cop(valor || 0)}</button>}
      </div>
    </div>
  );
}
