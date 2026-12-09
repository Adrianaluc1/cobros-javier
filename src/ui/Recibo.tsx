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
    `Cliente: ${prestamo.cliente}`,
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
        <header><b className="verde">✓ Pago registrado</b><button className="cerrar" onClick={onClose} aria-label="Cerrar">×</button></header>
        <pre className="recibo">{texto}</pre>
        <a className="primario wa" href={wa} target="_blank" rel="noreferrer">Enviar por WhatsApp{tel ? '' : ' (elegir contacto)'}</a>
        <button className="secundario" onClick={() => window.print()}>Imprimir o guardar PDF</button>
        <button className="secundario" onClick={onClose}>Siguiente cobro</button>
      </div>
    </div>
  );
}
