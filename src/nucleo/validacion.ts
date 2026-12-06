// Validación con viajes reales: compara Puntual con un cálculo básico y con lo que pasó de verdad.
// Responsable: Maricielo Cerrón (métricas).
//
// Los viajes se ordenan por fecha. Con el 70 % más antiguo se aprende el margen q de cada
// estudiante (ecuación 4) y con el 30 % más reciente se mide. Así nunca se evalúa con los mismos
// viajes con los que se aprendió.
import { aMinutos } from "./horas.ts";
import { COLCHON_MIN, FRACCION_CALIBRACION } from "./parametros.ts";
import { errorAbsolutoMedio, margenDePuntualidad, percentil } from "./prediccion.ts";

export type ViajeReal = {
  estudiante: string;
  /** 'AAAA-MM-DD' */
  fecha: string;
  salida: string;
  llegada: string;
  entrada: string;
  real: number;
  estimado: number;
  basico: number;
};

export type Metricas = {
  /** Error absoluto medio en minutos; null en «habitual», que no predice un tiempo. */
  eam: number | null;
  aTiempo: number;
  porcentaje: number;
  /** Intervalo de Wilson al 95 % del porcentaje. */
  intervalo: [number, number];
  medianaSobrante: number;
};

export type Validacion = {
  calibracion: number;
  prueba: number;
  margenes: Record<string, number>;
  puntual: Metricas;
  basico: Metricas;
  habitual: Metricas;
};

/** Intervalo de Wilson al 95 % para k éxitos en n intentos, en porcentaje. */
export const intervaloWilson = (k: number, n: number): [number, number] => {
  const z = 1.96;
  const p = k / n;
  const base = 1 + (z * z) / n;
  const centro = (p + (z * z) / (2 * n)) / base;
  const ancho = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / base;
  return [100 * Math.max(0, centro - ancho), 100 * Math.min(1, centro + ancho)];
};

/** Separa los viajes por tiempo: los más antiguos para aprender, los más recientes para probar. */
export const separarPorTiempo = (viajes: readonly ViajeReal[]): { calibracion: ViajeReal[]; prueba: ViajeReal[] } => {
  const orden = [...viajes].sort((a, b) => `${a.fecha} ${a.salida}`.localeCompare(`${b.fecha} ${b.salida}`));
  const corte = Math.floor(orden.length * FRACCION_CALIBRACION);
  return { calibracion: orden.slice(0, corte), prueba: orden.slice(corte) };
};

/** @param sobrantes minutos que sobran en cada viaje (negativo: llegó tarde) */
const medir = (sobrantes: number[], eam: number | null): Metricas => {
  const aTiempo = sobrantes.filter((s) => s >= 0).length;
  return {
    eam,
    aTiempo,
    porcentaje: (100 * aTiempo) / sobrantes.length,
    intervalo: intervaloWilson(aTiempo, sobrantes.length),
    medianaSobrante: percentil(sobrantes, 0.5),
  };
};

/** Calcula la tabla de resultados. Devuelve null si no hay viajes suficientes para separar. */
export const validar = (viajes: readonly ViajeReal[], colchon = COLCHON_MIN): Validacion | null => {
  const { calibracion, prueba } = separarPorTiempo(viajes);
  if (calibracion.length === 0 || prueba.length === 0) return null;

  const margenes: Record<string, number> = {};
  for (const estudiante of new Set(viajes.map((v) => v.estudiante))) {
    const razones = calibracion.filter((v) => v.estudiante === estudiante).map((v) => v.real / v.estimado);
    margenes[estudiante] = margenDePuntualidad(razones);
  }
  const reales = prueba.map((v) => v.real);
  return {
    calibracion: calibracion.length,
    prueba: prueba.length,
    margenes,
    // Si hubiera salido a la hora que indica cada cálculo, tenía q·T + B (o T + B) minutos.
    puntual: medir(
      prueba.map((v) => v.estimado * margenes[v.estudiante]! + colchon - v.real),
      errorAbsolutoMedio(reales, prueba.map((v) => v.estimado)),
    ),
    basico: medir(
      prueba.map((v) => v.basico + colchon - v.real),
      errorAbsolutoMedio(reales, prueba.map((v) => v.basico)),
    ),
    habitual: medir(prueba.map((v) => aMinutos(v.entrada) - aMinutos(v.llegada)), null),
  };
};
