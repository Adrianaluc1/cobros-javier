// Copia en la nube (Supabase, plan gratis). La app sigue funcionando sin señal:
// todo se guarda primero en el equipo y se sube cuando hay internet y sesión iniciada.
// Cada registro lleva _s (0 = falta subir, 1 = subido) y _m (fecha de la última modificación local).
import { createClient, type Session } from '@supabase/supabase-js';
import { cobroActual, db } from './db';
import { reclasificarRetiros } from './repo';

const COBRO = cobroActual();
const CLAVE_VERSION = COBRO === 'javier' ? 'nube-version' : `nube-version-${COBRO}`;

const URL_NUBE = 'https://lfoyufzpnhjgabdnymgn.supabase.co';
const CLAVE_PUBLICA = 'sb_publishable_zSi_9uD0yuXowbTe7RSUWw_ZOeGwadq';

export const supabase = createClient(URL_NUBE, CLAVE_PUBLICA, { auth: { persistSession: true, autoRefreshToken: true } });

const TABLAS = ['clientes', 'prestamos', 'pagos', 'gastos', 'ajustes'] as const;
type Tabla = (typeof TABLAS)[number];
// De `ajustes` solo viajan los datos del negocio (recibo); los respaldos locales no.
const AJUSTES_QUE_VIAJAN = new Set(['negocio']);

type Marcado = { _s?: 0 | 1; _m?: number };
// true mientras se escriben datos que llegan de la nube (dentro de una transacción de escritura, que bloquea la tabla).
let aplicandoNube: string | null = null;

for (const t of TABLAS) {
  const tb = db.table(t);
  tb.hook('creating', (_pk, obj: Marcado) => {
    if (obj._s !== 1 && aplicandoNube !== t) { obj._s = 0; obj._m = Date.now(); }
  });
  tb.hook('updating', (mods: object) => {
    // Escrituras que vienen de la nube (o marcan "subido") no cuentan como cambio local.
    if (aplicandoNube === t || (mods as Marcado)._s === 1 || Object.keys(mods).length === 0) return undefined;
    return { _s: 0, _m: Date.now() };
  });
}

export type EstadoNube = 'sin-sesion' | 'sincronizando' | 'al-dia' | 'sin-senal' | 'no-autorizado' | 'error';
export interface InfoNube { estado: EstadoNube; email?: string; pendientes: number; ultima?: string; mensaje?: string }

let info: InfoNube = { estado: 'sin-sesion', pendientes: 0 };
const oyentes = new Set<(i: InfoNube) => void>();
function publicar(cambio: Partial<InfoNube>) { info = { ...info, ...cambio }; oyentes.forEach((f) => f(info)); }
export function escucharNube(f: (i: InfoNube) => void) { oyentes.add(f); f(info); return () => { oyentes.delete(f); }; }

function dispositivo(): string {
  let d = localStorage.getItem('dispositivo');
  if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('dispositivo', d); }
  return d;
}

const pk = (t: Tabla) => (t === 'ajustes' ? 'clave' : 'id');

async function contarPendientes(): Promise<number> {
  let n = 0;
  for (const t of TABLAS) n += await db.table(t).filter((x: Marcado & { clave?: string }) => x._s !== 1 && (t !== 'ajustes' || AJUSTES_QUE_VIAJAN.has(x.clave ?? ''))).count();
  return n + (await db.cambios.where('sincronizado').equals(0).count());
}

async function subir() {
  for (const t of TABLAS) {
    const pend = (await db.table(t).filter((x: Marcado & { clave?: string }) => x._s !== 1 && (t !== 'ajustes' || AJUSTES_QUE_VIAJAN.has(x.clave ?? ''))).toArray()) as (Marcado & Record<string, unknown>)[];
    for (let i = 0; i < pend.length; i += 400) {
      const lote = pend.slice(i, i + 400);
      const filas = lote.map(({ _s: _x, ...datos }) => ({ cobro: COBRO, tabla: t, id: String(datos[pk(t)]), datos }));
      const { error } = await supabase.from('registros').upsert(filas);
      if (error) throw error;
      // Se marca como subido solo si nadie lo cambió mientras se subía.
      await db.transaction('rw', db.table(t), async () => {
        for (const r of lote) {
          const actual = (await db.table(t).get(r[pk(t)] as string)) as Marcado | undefined;
          if (actual && actual._m === r._m) await db.table(t).update(r[pk(t)] as string, { _s: 1 });
        }
      });
    }
  }
  // Historial de cambios: solo se sube (queda guardado en la nube).
  const cambios = await db.cambios.where('sincronizado').equals(0).toArray();
  for (let i = 0; i < cambios.length; i += 400) {
    const lote = cambios.slice(i, i + 400);
    const { error } = await supabase.from('registros').upsert(lote.map((c) => ({ cobro: COBRO, tabla: 'cambios', id: `${dispositivo()}-${c.seq}`, datos: c })));
    if (error) throw error;
    await db.cambios.bulkUpdate(lote.map((c) => ({ key: c.seq!, changes: { sincronizado: 1 as const } })));
  }
}

async function bajar() {
  let desde = Number(localStorage.getItem(CLAVE_VERSION) ?? 0);
  for (;;) {
    const { data, error } = await supabase.from('registros').select('tabla,id,datos,version')
      .eq('cobro', COBRO).in('tabla', TABLAS as unknown as string[]).gt('version', desde).order('version').limit(1000);
    if (error) throw error;
    if (!data?.length) break;
    for (const t of TABLAS) {
      const filas = data.filter((f) => f.tabla === t);
      if (!filas.length) continue;
      await db.transaction('rw', db.table(t), async () => {
        for (const f of filas) {
          const local = (await db.table(t).get(f.id)) as Marcado | undefined;
          const remoto = f.datos as Marcado;
          // Si en este equipo hay un cambio más nuevo sin subir, gana el local (se sube después).
          if (local && local._s !== 1 && (local._m ?? 0) > (remoto._m ?? 0)) continue;
          // Ya lo tengo igual (es lo que este mismo equipo subió): no se toca.
          if (local && local._s === 1 && local._m === remoto._m) continue;
          aplicandoNube = t;
          try { await db.table(t).put({ ...remoto, _s: 1 }); } finally { aplicandoNube = null; }
        }
      });
    }
    desde = data[data.length - 1].version;
    localStorage.setItem(CLAVE_VERSION, String(desde));
    if (data.length < 1000) break;
  }
}

let corriendo = false;
export async function sincronizar(): Promise<void> {
  if (corriendo) return;
  const { data } = await supabase.auth.getSession();
  const s: Session | null = data.session;
  if (!s) return publicar({ estado: 'sin-sesion', email: undefined, pendientes: await contarPendientes() });
  if (!navigator.onLine) return publicar({ estado: 'sin-senal', email: s.user.email, pendientes: await contarPendientes() });
  corriendo = true;
  publicar({ estado: 'sincronizando', email: s.user.email });
  try {
    const { data: yo } = await supabase.from('accesos').select('cobro').eq('cobro', COBRO).maybeSingle();
    if (!yo) { publicar({ estado: 'no-autorizado', pendientes: await contarPendientes() }); return; }
    await subir();
    await bajar();
    if (await reclasificarRetiros()) await subir();
    publicar({ estado: 'al-dia', pendientes: await contarPendientes(), ultima: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }), mensaje: undefined });
  } catch (e) {
    publicar({ estado: navigator.onLine ? 'error' : 'sin-senal', mensaje: (e as Error).message, pendientes: await contarPendientes() });
  } finally { corriendo = false; }
}

export async function entrar(email: string, clave: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: clave });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : error.message);
  localStorage.removeItem(CLAVE_VERSION); // primera vez en este equipo: baja todo
  localStorage.removeItem('cobro-confirmado'); // al entrar se elige el cobro
  await sincronizar();
}

export async function crearCuenta(email: string, clave: string) {
  const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password: clave, options: { emailRedirectTo: location.origin } });
  if (error) throw new Error(error.message);
  if (!data.session) return 'Te enviamos un correo para confirmar la cuenta. Ábrelo y luego entra aquí con tu correo y contraseña.';
  await sincronizar();
  return '';
}

/** Sesión guardada en el equipo (funciona sin señal). undefined = cargando. */
export function escucharSesion(f: (s: Session | null) => void) {
  supabase.auth.getSession().then(({ data }) => f(data.session));
  const { data } = supabase.auth.onAuthStateChange((_ev, s) => f(s));
  return () => data.subscription.unsubscribe();
}

export async function salir() {
  await sincronizar();
  await supabase.auth.signOut();
  publicar({ estado: 'sin-sesion', email: undefined });
}

/** Arranca la sincronización automática: al abrir, cada 20 segundos y al volver la señal. */
// 09/12: versiones viejas de la app bajaban los datos de TODOS los cobros y mezclaron Pueblos dentro de Javier.
// Una sola vez por equipo y cobro: se borra lo local que ya estaba en la nube y se vuelve a bajar todo (solo de este cobro).
// Lo que este equipo aún no ha subido se conserva.
const CLAVE_REPARACION = `reparado-2026-12-09-${COBRO}`;
async function repararMezcla() {
  if (localStorage.getItem(CLAVE_REPARACION)) return;
  await db.transaction('rw', TABLAS.map((t) => db.table(t)), async () => {
    for (const t of TABLAS) {
      const subidos = (await db.table(t).filter((x: Marcado) => x._s === 1).primaryKeys()) as string[];
      await db.table(t).bulkDelete(subidos);
    }
  });
  localStorage.setItem(CLAVE_VERSION, '0');
  localStorage.setItem(CLAVE_REPARACION, new Date().toISOString());
}

export function iniciarNube() {
  repararMezcla().then(() => reclasificarRetiros()).finally(() => sincronizar());
  setInterval(sincronizar, 20000);
  addEventListener('online', () => sincronizar());
  supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') sincronizar(); });
}

export interface Cobro { id: string; nombre: string }
/** Cobros a los que tiene acceso este correo. Se guarda copia para usar sin señal. */
export async function misCobros(): Promise<Cobro[]> {
  try {
    const { data, error } = await supabase.from('cobros').select('id,nombre').order('nombre');
    if (error) throw error;
    localStorage.setItem('mis-cobros', JSON.stringify(data ?? []));
    return data ?? [];
  } catch {
    // Sin señal o error de red: se usa la última lista conocida; si no hay, se sigue en el cobro de este equipo.
    const guardados = JSON.parse(localStorage.getItem('mis-cobros') ?? '[]') as Cobro[];
    return guardados.length ? guardados : [{ id: COBRO, nombre: COBRO === 'javier' ? 'COBRO JAVIER' : `COBRO ${COBRO.toUpperCase()}` }];
  }
}

/** Cambia de cobro: cada cobro usa su propia base en el equipo, por eso se recarga la app. */
export async function cambiarCobro(id: string) {
  if (id !== COBRO) { try { await sincronizar(); } catch { /* sigue igual: lo pendiente queda guardado en su base */ } }
  localStorage.setItem('cobro-actual', id);
  localStorage.setItem('cobro-confirmado', '1');
  if (id !== COBRO) location.reload();
}
export { COBRO as cobroEnUso };
