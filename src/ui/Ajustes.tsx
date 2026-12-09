import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { analizarExcel, confirmarImportacion, exportarJSON, type Reporte } from '../data/importar';
import { cop } from './datos';
import type { Negocio } from './Recibo';

export function Importar() {
  const [rep, setRep] = useState<Reporte | null>(null);
  const [estado, setEstado] = useState('');
  async function leer(f: File) {
    setEstado('Leyendo el Excel…'); setRep(null);
    try { setRep(await analizarExcel(await f.arrayBuffer())); setEstado(''); }
    catch (e) { setEstado(`No se pudo leer: ${(e as Error).message}`); }
  }
  async function confirmar() {
    if (!rep) return;
    setEstado('Guardando…');
    await confirmarImportacion(rep);
    setEstado(`Listo: ${rep.prestamos.length} préstamos y ${rep.pagos.length} pagos importados. Se guardó un respaldo de lo anterior.`);
    setRep(null);
  }
  return (
    <section>
      <h2>Importar Excel</h2>
      <p className="sub">Sube CONTROL_FINANCIERO_JAVIER.xlsx. Nada se guarda hasta que confirmes. Si lo vuelves a subir, los pagos que ya existen no se duplican.</p>
      <input type="file" accept=".xlsx" onChange={(e) => e.target.files?.[0] && leer(e.target.files[0])} />
      {estado && <p>{estado}</p>}
      {rep && (
        <div className="reporte">
          <div className="kpis">
            <div><span>Clientes</span><b>{rep.clientes.length}</b></div>
            <div><span>Préstamos</span><b>{rep.prestamos.length}</b></div>
            <div><span>Pagos</span><b>{rep.pagos.length}</b></div>
            <div><span>Cartera hoy</span><b>{cop(rep.totales.cartera)}</b></div>
          </div>
          <p className="sub">Capital pendiente {cop(rep.totales.capitalPendiente)} · Intereses cobrados {cop(rep.totales.intereses)}. Compara estas cifras con el DASHBOARD del Excel.</p>
          {rep.errores.length > 0 && <><h3 className="rojo">Errores ({rep.errores.length})</h3><ul>{rep.errores.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {rep.advertencias.length > 0 && <details><summary>Advertencias ({rep.advertencias.length})</summary><ul>{rep.advertencias.map((x) => <li key={x}>{x}</li>)}</ul></details>}
          <button className="primario" disabled={rep.errores.length > 0} onClick={confirmar}>Confirmar importación</button>
        </div>
      )}
    </section>
  );
}

export function Configuracion() {
  const guardado = useLiveQuery(async () => (await db.ajustes.get('negocio'))?.valor as Negocio | undefined);
  const usuario = useLiveQuery(async () => (await db.ajustes.get('usuario'))?.valor as string | undefined);
  const [neg, setNeg] = useState<Negocio>({ nombre: '', documento: '', telefono: '' });
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => { if (guardado) setNeg(guardado); }, [guardado]);
  useEffect(() => { if (usuario) setNombreUsuario(usuario); }, [usuario]);
  const pendientes = useLiveQuery(() => db.cambios.where('sincronizado').equals(0).count());

  async function guardar() {
    await db.ajustes.put({ clave: 'negocio', valor: neg });
    if (nombreUsuario) await db.ajustes.put({ clave: 'usuario', valor: nombreUsuario });
    setOk('Guardado');
  }
  async function respaldo() {
    const blob = new Blob([JSON.stringify(await exportarJSON())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `respaldo-cobros-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }
  return (
    <section>
      <h2>Datos del recibo</h2>
      <label className="campo">Nombre del negocio<input value={neg.nombre} onChange={(e) => setNeg({ ...neg, nombre: e.target.value })} /></label>
      <label className="campo">CC o NIT<input value={neg.documento} onChange={(e) => setNeg({ ...neg, documento: e.target.value })} /></label>
      <label className="campo">Teléfono<input inputMode="tel" value={neg.telefono} onChange={(e) => setNeg({ ...neg, telefono: e.target.value })} /></label>
      <label className="campo">Tu nombre (queda en el historial)<input value={nombreUsuario} onChange={(e) => setNombreUsuario(e.target.value)} /></label>
      <button className="primario" onClick={guardar}>Guardar</button> {ok && <span className="verde">{ok}</span>}
      <h2>Respaldo</h2>
      <p className="sub">Cambios guardados en este celular sin subir a la nube: {pendientes ?? 0}.</p>
      <button className="secundario" onClick={respaldo}>Descargar respaldo</button>
    </section>
  );
}
