// Importa el Excel real (fuera del repositorio) y verifica el cuadre.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { analizarExcel, calcularTotales } from './importar';

const RUTA = process.env.EXCEL ?? '/mnt/project-files/control-financiero/CONTROL_FINANCIERO_JAVIER.xlsx';

describe.skipIf(!existsSync(RUTA))('importación del Excel', () => {
  it('lee todo y cuadra con el Dashboard al 08/12/2026', async () => {
    const b = readFileSync(RUTA);
    const r = await analizarExcel(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    expect(r.errores).toEqual([]);
    expect(r.prestamos.length).toBe(287);
    expect(r.pagos.length).toBe(364);
    expect(r.gastos.length).toBe(57);
    const t = calcularTotales(r.prestamos, r.pagos, '2026-12-08');
    expect(Math.round(t.cartera)).toBe(103814000);
    expect(Math.round(t.capitalPendiente)).toBe(66603104);
    expect(Math.round(t.intereses)).toBe(26952862);
    console.log(r.advertencias.length, r.clientes.length, r.advertencias.slice(0, 5));
  }, 60000);
});
