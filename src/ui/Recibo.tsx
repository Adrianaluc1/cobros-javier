import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import type { Cliente, Pago, Prestamo } from '../engine/types';
import { cop, fechaCorta, telWhatsApp } from './datos';

export interface Negocio { nombre: string; documento: string; telefono: string }

export function textoRecibo(neg: Negocio | undefined, pago: Pago, prestamo: Prestamo, saldo: number) {
  return [
    `*${neg?.nombre || 'Recibo de pago'}*`,
    neg?.documento ? `CC/NIT: ${neg.documento}` : '',
    neg?.telefono ? `Tel: ${neg.telefono}` : '',
    '',
    `Recibo N° ${pago.id.slice(-8).toUpperCase()}`,
    `Fecha: ${fechaCorta(pago.fecha)}`,
    `Cliente: ${prestamo.cliente.toUpperCase()}`,
    `Valor recibido: ${cop(pago.valor)} (${pago.medio})`,
    `Saldo pendiente: ${cop(saldo)}`,
    '',
    'Gracias por su pago.',
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

export function Recibo({ pago, prestamo, cliente, saldo, onClose }: { pago: Pago; prestamo: Prestamo; cliente?: Cliente; saldo: number; onClose: () => void }) {
  const neg = useLiveQuery(async () => (await db.ajustes.get('negocio'))?.valor as Negocio | undefined);
  const texto = textoRecibo(neg, pago, prestamo, saldo);
  const tel = telWhatsApp(cliente?.telefono);
  const wa = `https://wa.me/${tel ?? ''}?text=${encodeURIComponent(texto)}`;
  return (
    <div className="hoja-fondo" onClick={onClose}>
      <div className="hoja" onClick={(e) => e.stopPropagation()}>
        <header><b className="verde">Pago registrado</b><button className="cerrar" onClick={onClose} aria-label="Cerrar">×</button></header>
        <div className="recibo-tarjeta">
          <div className="rt-cab">
            <img src="/logo.svg" alt="" />
            <div><b>{neg?.nombre || 'Recibo de pago'}</b>{neg?.documento && <small>CC/NIT {neg.documento}</small>}{neg?.telefono && <small>Tel. {neg.telefono}</small>}</div>
          </div>
          <div className="rt-num"><span>Recibo de pago</span><b>N° {pago.id.slice(-8).toUpperCase()}</b></div>
          <dl>
            <dt>Fecha</dt><dd>{fechaCorta(pago.fecha)}</dd>
            <dt>Cliente</dt><dd>{prestamo.cliente.toUpperCase()}</dd>
            <dt>Medio de pago</dt><dd>{pago.medio}</dd>
          </dl>
          <div className="rt-valor"><span>Valor recibido</span><b>{cop(pago.valor)}</b></div>
          <div className="rt-saldo"><span>Saldo pendiente</span><b>{cop(saldo)}</b></div>
          <p className="rt-gracias">Gracias por su pago.</p>
        </div>
        <a className="primario wa" href={wa} target="_blank" rel="noreferrer">Enviar por WhatsApp{tel ? '' : ' (elegir contacto)'}</a>
        <button className="secundario" onClick={() => window.print()}>Imprimir o guardar PDF</button>
        <button className="secundario" onClick={onClose}>Siguiente cobro</button>
      </div>
    </div>
  );
}
