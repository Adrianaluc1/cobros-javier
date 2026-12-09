// Utilidades de fecha sobre 'AAAA-MM-DD', sin zonas horarias.

const MS = 86400000;

export function aDia(f: string): number {
  const [y, m, d] = f.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS);
}

export function deDia(n: number): string {
  return new Date(n * MS).toISOString().slice(0, 10);
}

export function sumarDias(f: string, n: number): string {
  return deDia(aDia(f) + n);
}

export function diasEntre(desde: string, hasta: string): number {
  return aDia(hasta) - aDia(desde);
}

/** 1 = lunes … 7 = domingo (igual que WEEKDAY(x;2) en Excel). */
export function diaSemana(f: string): number {
  const d = new Date(aDia(f) * MS).getUTCDay();
  return d === 0 ? 7 : d;
}

function diasDelMes(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * ¿Toca cuota mensual en `f` para un préstamo hecho el día `diaBase`?
 * Regla de Adri (08/12/2026): si el mes no tiene ese día (29, 30 o 31),
 * la cuota cae al día siguiente, es decir, el 1 del mes siguiente.
 */
export function esDiaMensual(f: string, diaBase: number): boolean {
  const [y, m, d] = f.split('-').map(Number);
  if (d === diaBase) return true;
  if (d === 1) {
    const py = m === 1 ? y - 1 : y;
    const pm = m === 1 ? 12 : m - 1;
    return diaBase > diasDelMes(py, pm);
  }
  return false;
}

export function hoyBogota(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
}
