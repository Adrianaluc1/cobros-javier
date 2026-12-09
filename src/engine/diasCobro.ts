// Tabla copiada de LISTAS (E2:K64) del Excel original: 1 = se cobra ese día (lun..sáb).
export const DIAS_COBRO: Record<string, number[]> = {
 "Lunes a Sábado": [
  1,
  1,
  1,
  1,
  1,
  1
 ],
 "Lunes a Viernes": [
  1,
  1,
  1,
  1,
  1,
  0
 ],
 "Lunes": [
  1,
  0,
  0,
  0,
  0,
  0
 ],
 "Martes": [
  0,
  1,
  0,
  0,
  0,
  0
 ],
 "Miércoles": [
  0,
  0,
  1,
  0,
  0,
  0
 ],
 "Jueves": [
  0,
  0,
  0,
  1,
  0,
  0
 ],
 "Viernes": [
  0,
  0,
  0,
  0,
  1,
  0
 ],
 "Sábado": [
  0,
  0,
  0,
  0,
  0,
  1
 ],
 "Lunes y Martes": [
  1,
  1,
  0,
  0,
  0,
  0
 ],
 "Lunes y Miércoles": [
  1,
  0,
  1,
  0,
  0,
  0
 ],
 "Lunes y Jueves": [
  1,
  0,
  0,
  1,
  0,
  0
 ],
 "Lunes y Viernes": [
  1,
  0,
  0,
  0,
  1,
  0
 ],
 "Lunes y Sábado": [
  1,
  0,
  0,
  0,
  0,
  1
 ],
 "Martes y Miércoles": [
  0,
  1,
  1,
  0,
  0,
  0
 ],
 "Martes y Jueves": [
  0,
  1,
  0,
  1,
  0,
  0
 ],
 "Martes y Viernes": [
  0,
  1,
  0,
  0,
  1,
  0
 ],
 "Martes y Sábado": [
  0,
  1,
  0,
  0,
  0,
  1
 ],
 "Miércoles y Jueves": [
  0,
  0,
  1,
  1,
  0,
  0
 ],
 "Miércoles y Viernes": [
  0,
  0,
  1,
  0,
  1,
  0
 ],
 "Miércoles y Sábado": [
  0,
  0,
  1,
  0,
  0,
  1
 ],
 "Jueves y Viernes": [
  0,
  0,
  0,
  1,
  1,
  0
 ],
 "Jueves y Sábado": [
  0,
  0,
  0,
  1,
  0,
  1
 ],
 "Viernes y Sábado": [
  0,
  0,
  0,
  0,
  1,
  1
 ],
 "Lunes, Martes y Miércoles": [
  1,
  1,
  1,
  0,
  0,
  0
 ],
 "Lunes, Martes y Jueves": [
  1,
  1,
  0,
  1,
  0,
  0
 ],
 "Lunes, Martes y Viernes": [
  1,
  1,
  0,
  0,
  1,
  0
 ],
 "Lunes, Martes y Sábado": [
  1,
  1,
  0,
  0,
  0,
  1
 ],
 "Lunes, Miércoles y Jueves": [
  1,
  0,
  1,
  1,
  0,
  0
 ],
 "Lunes, Miércoles y Viernes": [
  1,
  0,
  1,
  0,
  1,
  0
 ],
 "Lunes, Miércoles y Sábado": [
  1,
  0,
  1,
  0,
  0,
  1
 ],
 "Lunes, Jueves y Viernes": [
  1,
  0,
  0,
  1,
  1,
  0
 ],
 "Lunes, Jueves y Sábado": [
  1,
  0,
  0,
  1,
  0,
  1
 ],
 "Lunes, Viernes y Sábado": [
  1,
  0,
  0,
  0,
  1,
  1
 ],
 "Martes, Miércoles y Jueves": [
  0,
  1,
  1,
  1,
  0,
  0
 ],
 "Martes, Miércoles y Viernes": [
  0,
  1,
  1,
  0,
  1,
  0
 ],
 "Martes, Miércoles y Sábado": [
  0,
  1,
  1,
  0,
  0,
  1
 ],
 "Martes, Jueves y Viernes": [
  0,
  1,
  0,
  1,
  1,
  0
 ],
 "Martes, Jueves y Sábado": [
  0,
  1,
  0,
  1,
  0,
  1
 ],
 "Martes, Viernes y Sábado": [
  0,
  1,
  0,
  0,
  1,
  1
 ],
 "Miércoles, Jueves y Viernes": [
  0,
  0,
  1,
  1,
  1,
  0
 ],
 "Miércoles, Jueves y Sábado": [
  0,
  0,
  1,
  1,
  0,
  1
 ],
 "Miércoles, Viernes y Sábado": [
  0,
  0,
  1,
  0,
  1,
  1
 ],
 "Jueves, Viernes y Sábado": [
  0,
  0,
  0,
  1,
  1,
  1
 ],
 "Lunes, Martes, Miércoles y Jueves": [
  1,
  1,
  1,
  1,
  0,
  0
 ],
 "Lunes, Martes, Miércoles y Viernes": [
  1,
  1,
  1,
  0,
  1,
  0
 ],
 "Lunes, Martes, Miércoles y Sábado": [
  1,
  1,
  1,
  0,
  0,
  1
 ],
 "Lunes, Martes, Jueves y Viernes": [
  1,
  1,
  0,
  1,
  1,
  0
 ],
 "Lunes, Martes, Jueves y Sábado": [
  1,
  1,
  0,
  1,
  0,
  1
 ],
 "Lunes, Martes, Viernes y Sábado": [
  1,
  1,
  0,
  0,
  1,
  1
 ],
 "Lunes, Miércoles, Jueves y Viernes": [
  1,
  0,
  1,
  1,
  1,
  0
 ],
 "Lunes, Miércoles, Jueves y Sábado": [
  1,
  0,
  1,
  1,
  0,
  1
 ],
 "Lunes, Miércoles, Viernes y Sábado": [
  1,
  0,
  1,
  0,
  1,
  1
 ],
 "Lunes, Jueves, Viernes y Sábado": [
  1,
  0,
  0,
  1,
  1,
  1
 ],
 "Martes, Miércoles, Jueves y Viernes": [
  0,
  1,
  1,
  1,
  1,
  0
 ],
 "Martes, Miércoles, Jueves y Sábado": [
  0,
  1,
  1,
  1,
  0,
  1
 ],
 "Martes, Miércoles, Viernes y Sábado": [
  0,
  1,
  1,
  0,
  1,
  1
 ],
 "Martes, Jueves, Viernes y Sábado": [
  0,
  1,
  0,
  1,
  1,
  1
 ],
 "Miércoles, Jueves, Viernes y Sábado": [
  0,
  0,
  1,
  1,
  1,
  1
 ],
 "Lunes, Martes, Miércoles, Jueves y Sábado": [
  1,
  1,
  1,
  1,
  0,
  1
 ],
 "Lunes, Martes, Miércoles, Viernes y Sábado": [
  1,
  1,
  1,
  0,
  1,
  1
 ],
 "Lunes, Martes, Jueves, Viernes y Sábado": [
  1,
  1,
  0,
  1,
  1,
  1
 ],
 "Lunes, Miércoles, Jueves, Viernes y Sábado": [
  1,
  0,
  1,
  1,
  1,
  1
 ],
 "Martes, Miércoles, Jueves, Viernes y Sábado": [
  0,
  1,
  1,
  1,
  1,
  1
 ]
};
