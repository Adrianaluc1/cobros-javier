import { useState } from 'react';
import { Cobros } from './ui/Cobros';
import { Clientes } from './ui/Clientes';
import { Configuracion, Importar } from './ui/Ajustes';
import { Inicio } from './ui/Inicio';
import { Prestamos } from './ui/Prestamos';
import { Cartera, Cierre, Gastos, RegistrarPago } from './ui/Operacion';
import { Reportes } from './ui/Reportes';
import { useDatos } from './ui/datos';
import { AvisoNube, EstadoMenu, PantallaEntrada, SinAutorizacion, useNube, useSesion } from './ui/Nube';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './data/db';

const VISTAS = [
  { id: 'inicio', t: 'Inicio', i: '🏠', movil: true },
  { id: 'cobros', t: 'Cobros del día', c: 'Cobros', i: '📋', movil: true },
  { id: 'clientes', t: 'Clientes', i: '👥' },
  { id: 'prestamos', t: 'Préstamos', i: '💵' },
  { id: 'pagar', t: 'Registrar pago', c: 'Pagar', i: '✅', movil: true },
  { id: 'cartera', t: 'Cartera', i: '📊', movil: true },
  { id: 'gastos', t: 'Gastos', i: '🧾' },
  { id: 'cierre', t: 'Cierre de caja', i: '🔒' },
  { id: 'reportes', t: 'Reportes', i: '📈' },
  { id: 'importar', t: 'Importar Excel', i: '⬆️' },
  { id: 'config', t: 'Configuración', i: '⚙️' },
] as const;
type Vista = (typeof VISTAS)[number]['id'];

export default function App() {
  const datos = useDatos();
  const [vista, setVista] = useState<Vista>('inicio');
  const [mas, setMas] = useState(false);
  const negocio = useLiveQuery(async () => ((await db.ajustes.get('negocio'))?.valor as { nombre?: string } | undefined)?.nombre);
  const sesion = useSesion();
  const nube = useNube();
  const vacio = datos && datos.prestamos.length === 0;
  const actual: Vista = vacio && vista !== 'config' ? 'importar' : vista;
  const ir = (v: string) => { setVista(v as Vista); setMas(false); window.scrollTo(0, 0); };
  if (sesion === undefined) return <div className="entrada"><p>Cargando…</p></div>;
  if (sesion === null) return <PantallaEntrada negocio={negocio} />;
  if (nube.estado === 'no-autorizado') return <SinAutorizacion email={sesion.user.email} />;
  return (
    <div className="app">
      <nav className={mas ? 'menu abierto' : 'menu'}>
        <div className="marca"><img src="/logo.svg" alt="" /><span>{negocio || 'Cobros'}<small className="version">versión {__VERSION__}</small></span></div>
        {VISTAS.map((v) => (
          <button key={v.id} className={`${actual === v.id ? 'on' : ''} ${'movil' in v ? 'principal' : 'secundaria'}`} onClick={() => ir(v.id)}>
            <span aria-hidden>{v.i}</span><em>{'c' in v ? v.c : v.t}</em><strong>{v.t}</strong>
          </button>
        ))}
<EstadoMenu />
        <button className="mas" onClick={() => setMas(!mas)}><span aria-hidden>☰</span><em>Más</em></button>
      </nav>
      <main>
        <AvisoNube ir={ir} />
        <h1>{VISTAS.find((v) => v.id === actual)?.t}</h1>
        {!datos ? <p>Cargando…</p>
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
