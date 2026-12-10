// Modelo de datos. Las fechas son 'AAAA-MM-DD' (hora Colombia, sin hora).

export type TipoPrestamo = 'Nuevo' | 'Reestructuración';
export type ClasePago = 'Abono' | 'Cruce reestructuración' | 'Ajuste';

export interface Cliente {
  id: string;
  nombre: string;
  telefono?: string;
  direccion?: string;
  localidad?: string;
  cc?: string;
}

export interface Prestamo {
  id: string;            // P-0001
  tarjeta: string;       // texto que une con PAGOS en el Excel
  clienteId: string;
  cliente: string;
  fecha: string;
  capital: number;
  cuotas: number;
  interes: number;       // fracción por mes (0.2 = 20%)
  meses: number;
  modalidad?: string;    // informativo: la frecuencia sale de meses y cuotas
  diaCobro?: string;     // "Lunes a Sábado", "Martes y Viernes", ...
  diasManual?: number;   // días entre cuotas fijados a mano
  tipo: TipoPrestamo;
  tarjetaOrigen?: string;
  montoRefinanciado?: number; // parte sin efectivo
  interesCapitalizado?: number;
  abonosSinFecha?: number;    // saldo de apertura histórico
  nota?: string;
  filaOrigen?: number;
  anulado?: boolean;
  motivoAnulacion?: string;
  acuerdo?: AcuerdoPago;
}

/** Acuerdo de pago pactado con el cliente. Desde `desde`, el cobro y el atraso se miden contra este acuerdo. */
export interface AcuerdoPago {
  desde: string;
  valor: number;       // valor pactado por cobro
  cadaDias: number;    // 1 diario, 7 semanal, 15 quincenal, 30 mensual
  diaCobro?: string;   // opcional: "Martes", "Martes, Jueves y Sábado"...
  nota?: string;
  creadoEn?: string;
}

export interface Pago {
  id: string;
  fecha: string;
  prestamoId: string;
  valor: number;
  medio: string;         // vacío en el Excel = Efectivo
  clase: ClasePago;
  nota?: string;
  anulado?: boolean;
  motivoAnulacion?: string;
  creadoPor?: string;
  creadoEn?: string;     // ISO con hora, para ordenar y para el historial
  filaOrigen?: number;
}

export type Alerta = 'CANCELADA' | 'VENCIDO' | 'EN ATRASO' | 'POR VENCER' | 'AL DÍA';

export const CATEGORIAS_GASTO: { nombre: string; resta: boolean }[] = [
  // Clasificación aprobada por Adri (08/12/2026). Desde 09/12 TODOS los gastos restan en la utilidad; la categoría es solo informativa.
  { nombre: 'Operación del negocio', resta: true },
  { nombre: 'Pérdida de cartera', resta: true },
  { nombre: 'Pagos de tarjetas', resta: false },
  { nombre: 'Personal / familiar', resta: false },
  { nombre: 'Sin detalle', resta: false },
];

/** Adri 09/12 8:53 pm: "RETIRO" es el retiro semanal de la operación → Operación del negocio. */
export function categoriaPorConcepto(concepto: string, categoria: string): string {
  return /RETIRO/i.test(concepto) ? 'Operación del negocio' : categoria;
}

export interface Gasto {
  id: string;
  fecha: string;          // '' si el Excel no trae una fecha válida
  valor: number;
  concepto: string;
  categoria: string;
  restaUtilidad: boolean;
  medio?: string;
  anulado?: boolean;
  motivoAnulacion?: string;
  creadoPor?: string;
  creadoEn?: string;
  filaOrigen?: number;
}
