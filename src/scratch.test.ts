import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cobrosDelDia, estadoPrestamo, diasEntreCuotas, tocaCobrar, valorCuota } from './engine/calculos';
import { sumarDias } from './engine/fechas';
const fx = JSON.parse(readFileSync('/home/user/app/fixtures/excel.json','utf8'));
it('x', () => {
  const clean = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
  const prestamos = fx.prestamos.map(clean);
  const por = new Map<string, any[]>(); for (const g of fx.pagos) por.set(g.prestamoId, [...(por.get(g.prestamoId) ?? []), g]);
  for (const f of ['2026-12-08','2026-12-09','2026-12-10']) {
    const l = cobrosDelDia(prestamos, por, f);
    console.log(f, l.length, 'hoy', l.filter(i=>i.cuotaHoy>0).length, l.filter(i=>i.cuotaHoy>0).map(i=>i.prestamo.cliente+'|'+i.prestamo.diaCobro).join(', '));
  }
  // atraso por días de cobro reales
  const f='2026-12-09';
  for (const p of prestamos) {
    const e = estadoPrestamo(p, por.get(p.id)??[], f); if(!e.activa) continue;
    const z = diasEntreCuotas(p);
    let k=0; for (let d=sumarDias(p.fecha,1); d<=f; d=sumarDias(d,1)) if (tocaCobrar(p,d)) k++;
    k=Math.min(k,p.cuotas);
    const esp = Math.min(e.valorFinal, k*e.valorCuota); const at2=Math.max(0,esp-e.abonosTotal);
    console.log(p.cliente.padEnd(26), (p.diaCobro||'-').padEnd(24), 'z',z, 'cuotasEsp',e.cuotasEsperadas,'real',k,'atraso',Math.round(e.atraso),'->',Math.round(at2));
  }
});
