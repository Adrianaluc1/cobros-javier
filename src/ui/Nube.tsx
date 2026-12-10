import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ChevronRight, CloudCheck, CloudOff, CloudUpload, TriangleAlert, Wallet } from 'lucide-react';
import { cambiarCobro, cobroEnUso, crearCuenta, entrar, escucharNube, escucharSesion, misCobros, salir, sincronizar, type Cobro, type InfoNube } from '../data/nube';

export function useNube() {
  const [i, setI] = useState<InfoNube>({ estado: 'sin-sesion', pendientes: 0 });
  useEffect(() => escucharNube(setI), []);
  return i;
}

/** Franja de estado arriba de cada pantalla. */
export function AvisoNube({ ir }: { ir: (v: string) => void }) {
  const n = useNube();
  if (n.estado === 'al-dia' || n.estado === 'sincronizando') return null;
  if (n.estado === 'sin-sesion') return <div className="nube alerta"><TriangleAlert size={16} /> Tus datos solo están en este equipo. Inicia sesión para guardarlos en la nube.<button className="link" onClick={() => ir('config')}>Iniciar sesión</button></div>;
  if (n.estado === 'sin-senal') return <div className="nube alerta"><CloudOff size={16} /> Sin señal: todo se guarda en el equipo y se sube solo al volver internet ({n.pendientes} pendientes).</div>;
  if (n.estado === 'no-autorizado') return <div className="nube mal">Tu correo {n.email} aún no está autorizado para ver los datos del negocio.</div>;
  return <div className="nube mal">No se pudo sincronizar: {n.mensaje}<button className="link" onClick={() => sincronizar()}>Reintentar</button></div>;
}

/** Texto corto para el menú. */
export function EstadoMenu({ corto }: { corto?: boolean }) {
  const n = useNube();
  const [I, txt, cls] = n.estado === 'al-dia' ? [CloudCheck, corto ? 'Guardado' : `Guardado en la nube${n.ultima ? ` · ${n.ultima.replace(/\s?a\.\s?m\./, ' am').replace(/\s?p\.\s?m\./, ' pm')}` : ''}`, 'ok']
    : n.estado === 'sincronizando' ? [CloudUpload, 'Guardando…', 'ok']
    : n.estado === 'sin-senal' ? [CloudOff, corto ? `${n.pendientes} por subir` : `Sin señal · ${n.pendientes} por subir`, 'alerta']
    : [TriangleAlert, corto ? 'Sin nube' : 'Solo en este equipo', 'alerta'];
  return <div className={`estado-nube ${cls}`}><I size={15} aria-hidden /> <span>{txt}</span></div>;
}

export function CuentaNube() {
  const n = useNube();
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function hacer(f: () => Promise<unknown>) {
    setMsg(''); setOcupado(true);
    try { const r = await f(); if (typeof r === 'string' && r) setMsg(r); } catch (e) { setMsg((e as Error).message); } finally { setOcupado(false); }
  }
  if (n.estado !== 'sin-sesion') return (
    <div className="panel">
      <h3>Nube</h3>
      <p>Sesión: <b>{n.email}</b></p>
      <p className="sub">{n.estado === 'al-dia' ? `Todo guardado en la nube${n.ultima ? ` (última vez ${n.ultima})` : ''}.` : n.estado === 'sincronizando' ? 'Guardando…' : n.estado === 'sin-senal' ? `Sin señal. ${n.pendientes} cambios esperan para subir.` : n.estado === 'no-autorizado' ? 'Este correo aún no está autorizado.' : `Error: ${n.mensaje}`}</p>
      <div className="botones">
        <button className="secundario" disabled={ocupado} onClick={() => hacer(sincronizar)}>Sincronizar ahora</button>
        <button className="secundario" disabled={ocupado} onClick={() => hacer(salir)}>Cerrar sesión</button>
      </div>
    </div>
  );
  return (
    <div className="panel form">
      <h3>Guardar en la nube</h3>
      <p className="sub">Con tu cuenta, los pagos, préstamos y gastos quedan guardados en la nube y se ven en el celular y el computador. Sin señal sigue funcionando y sube todo cuando vuelve internet.</p>
      <label className="campo">Correo<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="campo">Contraseña<input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></label>
      {msg && <p className="sub">{msg}</p>}
      <div className="botones">
        <button className="primario" disabled={ocupado || !email || !clave} onClick={() => hacer(() => entrar(email, clave))}>Entrar</button>
        <button className="secundario" disabled={ocupado || !email || clave.length < 6} onClick={() => hacer(() => crearCuenta(email, clave))}>Crear cuenta</button>
      </div>
    </div>
  );
}

export function useSesion() {
  const [s, setS] = useState<Session | null | undefined>(undefined);
  useEffect(() => escucharSesion(setS), []);
  return s;
}

/** Pantalla de entrada: nada se muestra sin iniciar sesión. */
export function PantallaEntrada({ negocio }: { negocio?: string }) {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [msg, setMsg] = useState('');
  const [nueva, setNueva] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  async function enviar(e: React.FormEvent) {
    e.preventDefault(); setMsg(''); setOcupado(true);
    try {
      if (nueva) { const r = await crearCuenta(email, clave); if (r) setMsg(r); }
      else await entrar(email, clave);
    } catch (err) { setMsg((err as Error).message); } finally { setOcupado(false); }
  }
  return (
    <div className="entrada">
      <form className="entrada-caja" onSubmit={enviar}>
        <img src="/logo.svg" alt="" />
        <h1>{negocio || 'Cobros'}</h1>
        <p className="sub">{nueva ? 'Crea tu cuenta con un correo autorizado.' : 'Inicia sesión para ver la información.'}</p>
        <label className="campo">Correo<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="campo">Contraseña<input type="password" autoComplete={nueva ? 'new-password' : 'current-password'} value={clave} onChange={(e) => setClave(e.target.value)} required minLength={6} /></label>
        {msg && <p className="aviso">{msg}</p>}
        <button className="primario" disabled={ocupado}>{ocupado ? 'Un momento…' : nueva ? 'Crear cuenta' : 'Entrar'}</button>
        <button type="button" className="link" onClick={() => { setNueva(!nueva); setMsg(''); }}>{nueva ? 'Ya tengo cuenta: entrar' : '¿Primera vez? Crear cuenta'}</button>
      </form>
    </div>
  );
}

export function SinAutorizacion({ email }: { email?: string }) {
  return (
    <div className="entrada"><div className="entrada-caja">
      <img src="/logo.svg" alt="" />
      <h1>Acceso pendiente</h1>
      <p>El correo <b>{email}</b> no está autorizado para ver la información del negocio.</p>
      <button className="secundario" onClick={() => salir()}>Cerrar sesión</button>
    </div></div>
  );
}

/** Cobros a los que entra este correo. undefined = cargando. */
export function useCobros(activo: boolean) {
  const [lista, setLista] = useState<Cobro[] | undefined>(undefined);
  useEffect(() => { if (activo) misCobros().then(setLista); }, [activo]);
  return lista;
}

export function SelectorCobro({ cobros, negocio }: { cobros: Cobro[]; negocio?: string }) {
  return (
    <div className="entrada"><div className="entrada-caja selector-cobro">
      <img src="/logo.svg" alt="" />
      {negocio && <small className="negocio">{negocio}</small>}
      <h1>¿A qué cobro quieres entrar?</h1>
      <div className="lista-cobros">
        {cobros.map((c) => (
          <button key={c.id} className={c.id === cobroEnUso ? 'actual' : ''} onClick={() => cambiarCobro(c.id)}>
            <Wallet size={22} strokeWidth={1.8} aria-hidden />
            <span><b>{c.nombre}</b>{c.id === cobroEnUso && <small>Último usado</small>}</span>
            <ChevronRight size={18} aria-hidden />
          </button>
        ))}
      </div>
      <button className="link" onClick={() => salir()}>Cerrar sesión</button>
    </div></div>
  );
}
