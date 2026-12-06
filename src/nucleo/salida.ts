// Hora de salida más tardía que llega a tiempo: ecuación (5) del informe.
// Responsable: Alessandro Villogas (salida).
//
//   s* = max { s : s + q·T(s) + B ≤ H }                                                  (5)
//
// T(s) es la suma de los TIEMPOS (no de los costos) del viaje elegido al salir en el minuto s.
// Como los factores cambian por franjas de 15 minutos, cada franja necesita un solo cálculo de ruta
// y el resultado se guarda: en la ventana de 120 minutos hay como máximo nueve cálculos.
// Al final se repite sin lluvia ni cierres para obtener la salida habitual; si la recomendada es
// 5 minutos o más temprana, se muestra un aviso con la causa.
import type { RedPreparada } from "./contexto.ts";
import { COLCHON_MIN, MINUTOS_PARA_AVISO, MINUTOS_POR_FRANJA, VENTANA_BUSQUEDA_MIN } from "./parametros.ts";
import { mejorViaje, type Consulta, type Viaje } from "./transbordo.ts";

export type BusquedaSalida = {
  /** Hora de entrada H, en minutos desde la medianoche. */
  entrada: number;
  /** Margen q (1,15 sin historial). */
  margen: number;
  /** Colchón B en minutos. */
  colchon?: number;
  /** La búsqueda empieza este número de minutos antes de la entrada. */
  ventana?: number;
  /** Minutos de viaje T(s) al salir en el minuto s, o null si no hay ruta. */
  tiempoDeViaje: (salida: number) => number | null;
};

export type Salida = { salida: number; minutosViaje: number };

/** Recorre los minutos desde H hacia atrás y devuelve el primero que cumple (5), es decir, el más tardío. */
export const horaMasTardia = (b: BusquedaSalida): Salida | null => {
  const colchon = b.colchon ?? COLCHON_MIN;
  const ventana = b.ventana ?? VENTANA_BUSQUEDA_MIN;
  for (let s = b.entrada; s >= b.entrada - ventana; s--) {
    const minutosViaje = b.tiempoDeViaje(s);
    if (minutosViaje === null) continue;
    if (s + b.margen * minutosViaje + colchon <= b.entrada + 1e-9) return { salida: s, minutosViaje };
  }
  return null;
};

export const inicioDeFranja = (minuto: number): number => Math.floor(minuto / MINUTOS_POR_FRANJA) * MINUTOS_POR_FRANJA;

export type SalidaConViaje = Salida & { viaje: Viaje };

export type Plan = {
  entrada: number;
  margen: number;
  /** Con las condiciones de hoy (lluvia y cierres). */
  recomendada: SalidaConViaje | null;
  /** Sin lluvia ni cierres. */
  habitual: SalidaConViaje | null;
  aviso: { minutosAntes: number; causas: string[] } | null;
  /** Cuántas veces se calculó una ruta (una por franja). */
  calculos: number;
};

/** Busca la salida para una consulta; el minuto de las condiciones lo pone cada franja. */
const buscarConFranjas = (ctx: RedPreparada, consulta: Consulta, entrada: number, margen: number, colchon?: number) => {
  const porFranja = new Map<number, Viaje | null>();
  const viajeEn = (s: number): Viaje | null => {
    const franja = inicioDeFranja(s);
    if (!porFranja.has(franja)) {
      porFranja.set(franja, mejorViaje(ctx, { ...consulta, condiciones: { ...consulta.condiciones, minuto: franja } }));
    }
    return porFranja.get(franja)!;
  };
  const salida = horaMasTardia({ entrada, margen, colchon, tiempoDeViaje: (s) => viajeEn(s)?.minutos.total ?? null });
  const resultado: SalidaConViaje | null = salida ? { ...salida, viaje: viajeEn(salida.salida)! } : null;
  return { resultado, calculos: porFranja.size };
};

export const planificarSalida = (
  ctx: RedPreparada,
  consulta: Consulta,
  entrada: number,
  margen: number,
  colchon?: number
): Plan => {
  const hoy = buscarConFranjas(ctx, consulta, entrada, margen, colchon);
  const condicionesNormales = { ...consulta.condiciones, lluvia: "sin" as const };
  const normal = buscarConFranjas(ctx, { ...consulta, condiciones: condicionesNormales, cerrados: undefined }, entrada, margen, colchon);

  let aviso: Plan["aviso"] = null;
  if (hoy.resultado && normal.resultado) {
    const minutosAntes = normal.resultado.salida - hoy.resultado.salida;
    if (minutosAntes >= MINUTOS_PARA_AVISO) {
      const causas: string[] = [];
      if (consulta.condiciones.lluvia !== "sin") causas.push(`lluvia ${consulta.condiciones.lluvia}`);
      const usados = new Set(normal.resultado.viaje.tramosVehiculo);
      if ([...(consulta.cerrados ?? [])].some((tramo) => usados.has(tramo))) causas.push("calle cerrada en la ruta habitual");
      aviso = { minutosAntes, causas };
    }
  }
  return {
    entrada,
    margen,
    recomendada: hoy.resultado,
    habitual: normal.resultado,
    aviso,
    calculos: hoy.calculos + normal.calculos,
  };
};
