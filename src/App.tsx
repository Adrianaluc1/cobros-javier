import { useState } from 'react';
import { Cobros } from './ui/Cobros';
import { Clientes } from './ui/Clientes';
import { Configuracion, Importar } from './ui/Ajustes';
import { useDatos } from './ui/datos';

const VISTAS = [
  { id: 'cobros', t: 'Cobros del día', i: '📋' },
  { id: 'clientes', t: 'Clientes', i: '👥' },
  { id: 'importar', t: 'Importar', i: '⬆️' },
  { id: 'config', t: 'Configuración', i: '⚙️' },
] as const;
type Vista = (typeof VISTAS)[number]['id'];

export default function App() {
  const datos = useDatos();
  const [vista, setVista] = useState<Vista>('cobros');
  const vacio = datos && datos.prestamos.length === 0;
  const actual = vacio && vista !== 'config' ? 'importar' : vista;
  return (
    <div className="app">
      <nav className="menu">
        <div className="marca">Cobros</div>
        {VISTAS.map((v) => (
          <button key={v.id} className={actual === v.id ? 'on' : ''} onClick={() => setVista(v.id)}>
            <span aria-hidden>{v.i}</span>{v.t}
          </button>
        ))}
      </nav>
      <main>
        <h1>{VISTAS.find((v) => v.id === actual)?.t}</h1>
        {!datos ? <p>Cargando…</p>
          : actual === 'cobros' ? <Cobros datos={datos} />
          : actual === 'clientes' ? <Clientes datos={datos} />
          : actual === 'importar' ? <Importar />
          : <Configuracion />}
      </main>
    </div>
  );
}
