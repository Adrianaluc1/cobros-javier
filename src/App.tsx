import { useState } from 'react';
import { CalendarCheck, ChartColumn, CircleDollarSign, FileUp, HandCoins, LayoutDashboard, Landmark, Menu, Receipt, Settings, Users, Wallet } from 'lucide-react';
import { Cobros } from './ui/Cobros';
import { Clientes } from './ui/Clientes';
import { Configuracion, Importar } from './ui/Ajustes';
import { Inicio } from './ui/Inicio';
import { Prestamos } from './ui/Prestamos';
import { Cartera, Cierre, Gastos, RegistrarPago } from './ui/Operacion';
import { Reportes } from './ui/Reportes';
import { useDatos } from './ui/datos';
import { AvisoNube, EstadoMenu, PantallaEntrada, SelectorCobro, SinAutorizacion, useCobros, useNube, useSesion } from './ui/Nube';
import { cambiarCobro, cobroEnUso } from './data/nube';
import { ArrowLeftRight } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './data/db';

const VISTAS = [
  { id: 'inicio', t: 'Inicio', i: LayoutDashboard, movil: true },
  { id: 'cobros', t: 'Cobros del día', c: 'Cobros', i: CalendarCheck, movil: true },
  { id: 'clientes', t: 'Clientes', i: Users },
  { id: 'prestamos', t: 'Préstamos', i: HandCoins },
  { id: 'pagar', t: 'Registrar pago', c: 'Pagar', i: CircleDollarSign, movil: true },
  { id: 'cartera', t: 'Cartera', i: Wallet, movil: true },
  { id: 'gastos', t: 'Gastos', i: Receipt },
  { id: 'cierre', t: 'Cierre de caja', i: Landmark },
  { id: 'reportes', t: 'Reportes', i: ChartColumn },
  { id: 'importar', t: 'Importar Excel', i: FileUp },
  { id: 'config', t: 'Configuración', i: Settings },
] as const;
type Vista = (typeof VISTAS)[number]['id'];

export default function App() {
  const datos = useDatos();
  const [vista, setVista] = useState<Vista>('inicio');
  const [mas, setMas] = useState(false);
  const negocioCobro = useLiveQuery(async () => ((await db.ajustes.get('negocio'))?.valor as { nombre?: string } | undefined)?.nombre);
  // El nombre del negocio es el mismo en todos los cobros: si este cobro aún no lo tiene, se usa el último conocido.
  if (negocioCobro) localStorage.setItem('negocio-nombre', negocioCobro);
  const negocio = negocioCobro || localStorage.getItem('negocio-nombre') || undefined;
  const sesion = useSesion();
  const nube = useNube();
  const vacio = datos && datos.prestamos.length === 0;
  const actual: Vista = vacio && vista === 'inicio' ? 'importar' : vista;
  const cobros = useCobros(!!sesion);
  const miCobro = cobros?.find((c) => c.id === cobroEnUso);
  const ir = (v: string) => { setVista(v as Vista); setMas(false); window.scrollTo(0, 0); };
  if (sesion === undefined) return <div className="entrada carga"><img src="/logo.svg" alt="" /><p>Cargando…</p></div>;
  if (sesion === null) return <PantallaEntrada negocio={negocio} />;
  if (cobros === undefined) return <div className="entrada carga"><img src="/logo.svg" alt="" /><p>Cargando…</p></div>;
  if (cobros.length === 0 && navigator.onLine) return <SinAutorizacion email={sesion.user.email} />;
  if (cobros.length > 0 && !miCobro) {
    if (cobros.length === 1) { cambiarCobro(cobros[0].id); return <div className="entrada carga"><img src="/logo.svg" alt="" /><p>Abriendo cobro…</p></div>; }
    return <SelectorCobro cobros={cobros} negocio={negocio} />;
  }
  if (cobros.length > 1 && !localStorage.getItem('cobro-confirmado')) return <SelectorCobro cobros={cobros} negocio={negocio} />;
  if (nube.estado === 'no-autorizado') return <SinAutorizacion email={sesion.user.email} />;
  return (
    <div className="app">
      <nav className={mas ? 'menu abierto' : 'menu'}>
        <div className="marca"><img src="/logo.svg" alt="" /><span><b title={negocio}>{negocio || 'Cobros'}</b><small className="version">versión {__VERSION__}</small></span></div>
        {miCobro && <div className="cobro-actual"><span>{miCobro.nombre}</span>{(cobros?.length ?? 0) > 1 && <button onClick={() => { localStorage.removeItem('cobro-confirmado'); location.reload(); }} title="Cambiar de cobro"><ArrowLeftRight size={14} aria-hidden /> Cambiar</button>}</div>}
        {VISTAS.map((v) => (
          <button key={v.id} className={`${actual === v.id ? 'on' : ''} ${'movil' in v ? 'principal' : 'secundaria'}`} onClick={() => ir(v.id)}>
            <v.i size={19} strokeWidth={1.8} aria-hidden /><em>{'c' in v ? v.c : v.t}</em><strong>{v.t}</strong>
          </button>
        ))}
<EstadoMenu />
        <button className="mas" onClick={() => setMas(!mas)}><Menu size={19} strokeWidth={1.8} aria-hidden /><em>Más</em></button>
      </nav>
      <header className="barra-movil"><img src="/logo.svg" alt="" /><span className="bm-txt"><b>{negocio || 'Cobros'}</b>{miCobro && <small onClick={() => { if ((cobros?.length ?? 0) > 1) { localStorage.removeItem('cobro-confirmado'); location.reload(); } }}>{miCobro.nombre}{(cobros?.length ?? 0) > 1 ? ' · cambiar' : ''}</small>}</span><EstadoMenu corto /></header>
      <main>
        <AvisoNube ir={ir} />
        <h1>{VISTAS.find((v) => v.id === actual)?.t}</h1>
        {!datos ? <div className="carga"><img src="/logo.svg" alt="" /><p>Cargando datos…</p></div>
          : actual === 'inicio' ? <Inicio datos={datos} ir={ir} />
          : actual === 'cobros' ? <Cobros datos={datos} />
          : actual === 'clientes' ? <Clientes datos={datos} />
          : actual === 'prestamos' ? <Prestamos datos={datos} />
          : actual === 'pagar' ? <RegistrarPago datos={datos} />
          : actual === 'cartera' ? <Cartera datos={datos} />
          : actual === 'gastos' ? <Gastos datos={datos} />
          : actual === 'cierre' ? <Cierre datos={datos} />
          : actual === 'reportes' ? <Reportes datos={datos} />
          : actual === 'importar' ? <Importar />
          : <Configuracion />}
      </main>
    </div>
  );
}
