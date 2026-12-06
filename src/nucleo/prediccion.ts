// Margen de puntualidad aprendido de los viajes reales: ecuación (4) del informe.
// Responsable: Maricielo Cerrón (prediccion).
//
//   q = P80( T_real / T_estimado )                                                     (4)
//
// El percentil se calcula con interpolación lineal (tipo 7 de Hyndman y Fan, el mismo que usan
// Excel con PERCENTIL.INC y R por defecto). Con menos de 10 viajes no hay datos suficientes y se
// usa q = 1,15. Las razones vienen de la consulta Q1 de consultas.sql.
import { MARGEN_SIN_HISTORIAL, PERCENTIL_MARGEN, VIAJES_MINIMOS } from "./parametros.ts";

/**
 * Percentil p (entre 0 y 1) con interpolación lineal:
 * se ordenan los n valores, h = (n − 1)·p, y se interpola entre las posiciones ⌊h⌋ y ⌊h⌋ + 1.
 */
export const percentil = (valores: readonly number[], p: number): number => {
  if (valores.length === 0) throw new Error("No se puede calcular un percentil sin valores");
  if (p < 0 || p > 1) throw new Error("El percentil debe estar entre 0 y 1");
  const ordenados = [...valores].sort((a, b) => a - b);
  const h = (ordenados.length - 1) * p;
  const abajo = Math.floor(h);
  const arriba = Math.min(abajo + 1, ordenados.length - 1);
  return ordenados[abajo]! + (h - abajo) * (ordenados[arriba]! - ordenados[abajo]!);
};

/** Margen q de un estudiante a partir de sus razones real/estimado. */
export const margenDePuntualidad = (razones: readonly number[]): number =>
  razones.length < VIAJES_MINIMOS ? MARGEN_SIN_HISTORIAL : percentil(razones, PERCENTIL_MARGEN);

/** Error absoluto medio: ecuación (9). */
export const errorAbsolutoMedio = (reales: readonly number[], predichos: readonly number[]): number => {
  if (reales.length !== predichos.length || reales.length === 0) {
    throw new Error("Se necesitan listas del mismo tamaño y no vacías");
  }
  return reales.reduce((suma, real, i) => suma + Math.abs(real - predichos[i]!), 0) / reales.length;
};
