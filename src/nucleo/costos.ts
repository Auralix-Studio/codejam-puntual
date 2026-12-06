// Tiempo, riesgo y costo de cada tramo: ecuaciones (1), (2) y (6) del informe.
// Responsable: Alessandro Villogas (grafo).
//
//   t_e = (L_e / v_e) · F_h · F_c · F_m        tiempo en minutos               (1)
//   c_e = t_e · (1 + λ · r_e)                   costo que minimiza Dijkstra     (2)
//   Riesgo(R) = Σ t_e · r_e                     riesgo de una ruta              (6)
//
// El factor de hora F_h solo se aplica a los vehículos. El riesgo r_e es riesgo peatonal, así que
// el perfil (λ) cambia el camino a pie; el tramo en vehículo se elige por tiempo.
import {
  COSTO_MINIMO,
  FACTOR_LLUVIA,
  FACTOR_MODO,
  FACTOR_PUNTA,
  HORA_PASAJES_RIESGOSOS,
  HORAS_PUNTA,
  LAMBDA,
  PASAJES,
  PENALIDAD_ACCESIBLE,
  RIESGO_REPORTADO,
  SIN_PAVIMENTAR,
  VELOCIDAD_KMH,
  VELOCIDAD_PIE_KMH,
  VIAS_PRINCIPALES,
  type Lluvia,
  type Modo,
  type Perfil,
} from "./parametros.ts";
import type { Red, Tramo } from "./red.ts";

export type Condiciones = {
  /** Minuto del día en que se recorre la red (por ejemplo, 6:20 = 380). */
  minuto: number;
  lluvia: Lluvia;
  perfil: Perfil;
  modo: Modo;
  /** El domingo no hay hora punta. */
  domingo?: boolean;
  /** Tramos reportados como peligrosos (evento_vial de tipo riesgo): tienen r = 2. */
  riesgosos?: ReadonlySet<number>;
};

export type PesosRed = {
  /** Minutos en vehículo por tramo (Infinity si no es vehicular). */
  tiempoVeh: Float64Array;
  /** Minutos a pie por tramo (Infinity si no es peatonal). */
  tiempoPie: Float64Array;
  /** Riesgo peatonal r_e por tramo. */
  riesgo: Float64Array;
  /** Costo a pie (2), con el perfil aplicado. */
  costoPie: Float64Array;
};

export const kmhAMetrosPorMinuto = (kmh: number): number => (kmh * 1000) / 60;

export const esHoraPunta = (minuto: number, domingo = false): boolean =>
  !domingo && HORAS_PUNTA.some(([inicio, fin]) => minuto >= inicio && minuto < fin);

/** Nodos donde termina alguna vía principal: cruzarlos significa cruzar una avenida. */
export const nodosDeAvenida = (red: Red): Uint8Array => {
  const marca = new Uint8Array(red.nodos.length);
  for (const t of red.tramos) {
    if (VIAS_PRINCIPALES.has(t.tipo)) marca[t.u] = marca[t.v] = 1;
  }
  return marca;
};

/** Riesgo peatonal del tramo según su tipo de vía (Tabla V). */
export const riesgoBase = (t: Tramo, minuto: number, avenida: Uint8Array): number => {
  if (VIAS_PRINCIPALES.has(t.tipo)) return 1;
  if (PASAJES.has(t.tipo)) return minuto < HORA_PASAJES_RIESGOSOS ? 1 : 0;
  if (t.tipo === "service" || t.tipo === "track") return 0;
  // Terciaria, residencial y similares: riesgo 1 solo si el tramo toca una avenida.
  return avenida[t.u] || avenida[t.v] ? 1 : 0;
};

export const tiempoVehiculo = (t: Tramo, c: Condiciones): number => {
  if (!t.veh) return Infinity;
  const velocidad = kmhAMetrosPorMinuto(VELOCIDAD_KMH[t.tipo] ?? 20);
  const punta = esHoraPunta(c.minuto, c.domingo);
  const factorHora = !punta ? 1 : VIAS_PRINCIPALES.has(t.tipo) ? FACTOR_PUNTA.principal : FACTOR_PUNTA.local;
  const minutos = (t.largo / velocidad) * factorHora * FACTOR_LLUVIA[c.lluvia].vehiculo * FACTOR_MODO[c.modo];
  return Math.max(COSTO_MINIMO, minutos);
};

export const tiempoPeaton = (t: Tramo, c: Condiciones): number => {
  if (!t.pie) return Infinity;
  const minutos = (t.largo / kmhAMetrosPorMinuto(VELOCIDAD_PIE_KMH)) * FACTOR_LLUVIA[c.lluvia].pie;
  return Math.max(COSTO_MINIMO, minutos);
};

/** Calcula tiempo, riesgo y costo de todos los tramos para unas condiciones dadas. */
export const calcularPesos = (red: Red, c: Condiciones, avenida: Uint8Array = nodosDeAvenida(red)): PesosRed => {
  const n = red.tramos.length;
  const tiempoVeh = new Float64Array(n);
  const tiempoPie = new Float64Array(n);
  const riesgo = new Float64Array(n);
  const costoPie = new Float64Array(n);
  const lambda = LAMBDA[c.perfil];

  for (const t of red.tramos) {
    tiempoVeh[t.id] = tiempoVehiculo(t, c);
    tiempoPie[t.id] = tiempoPeaton(t, c);
    riesgo[t.id] = c.riesgosos?.has(t.id) ? RIESGO_REPORTADO : riesgoBase(t, c.minuto, avenida);

    let costo = tiempoPie[t.id]! * (1 + lambda * riesgo[t.id]!);
    if (c.perfil === "accesible") {
      if (t.escaleras) costo *= PENALIDAD_ACCESIBLE.escaleras;
      if (SIN_PAVIMENTAR.has(t.superficie)) costo *= PENALIDAD_ACCESIBLE.sinPavimentar;
    }
    costoPie[t.id] = costo;
  }
  return { tiempoVeh, tiempoPie, riesgo, costoPie };
};

/** Riesgo de una ruta a pie: ecuación (6). */
export const riesgoRuta = (tramos: readonly number[], pesos: PesosRed): number =>
  tramos.reduce((suma, e) => suma + pesos.tiempoPie[e]! * pesos.riesgo[e]!, 0);
