// Mejor ruta y mejor punto de bajada: ecuación (3) del informe.
// Responsable: Alessandro Villogas (transbordo).
//
//   p* = arg min_{p ∈ P} [ C_veh(o, p) + C_tr(p) + C_pie(p, d) ]                         (3)
//
// Una sola búsqueda peatonal DESDE el destino da el costo a pie desde todos los puntos de bajada,
// porque caminar es simétrico. Una búsqueda vehicular desde el origen da C_veh(o, p) para todos.
// Luego se comparan todos los candidatos; el viaje directo hasta la puerta es un candidato más.
// En combi, P son los paraderos de la línea: se sube en un paradero, se viaja por el recorrido de
// la línea y el transbordo incluye caminar hasta el paradero y esperar f/2.
import { calcularPesos, riesgoRuta, type Condiciones, type PesosRed } from "./costos.ts";
import type { RedPreparada } from "./contexto.ts";
import { dijkstra, reconstruirCamino, sumarPorTramo } from "./dijkstra.ts";
import type { Grafo } from "./grafo.ts";
import { MINUTOS_BAJAR_TAXI, MINUTOS_ESTACIONAR } from "./parametros.ts";

/** Línea de combi mapeada por el equipo. */
export type Linea = {
  nombre: string;
  /** Nodos del recorrido completo, en orden (cada par consecutivo es un arco vehicular). */
  recorrido: number[];
  /** Posiciones de `recorrido` donde hay paradero. */
  paraderos: number[];
  /** Minutos entre unidades. */
  frecuencia: number;
};

export type Consulta = {
  origen: number;
  /** Puerta del destino (nodo peatonal y vehicular). */
  destino: number;
  condiciones: Condiciones;
  /** Taxi y auto: puntos de bajada candidatos además del destino. */
  candidatos?: readonly number[];
  /** Combi: la línea que toma el estudiante. */
  linea?: Linea;
  /** Calles cerradas: no las usan los vehículos. */
  cerrados?: ReadonlySet<number>;
};

export type Viaje = {
  modo: Condiciones["modo"];
  /** Nodo donde baja del vehículo (el destino si va directo o a pie). */
  bajada: number;
  directo: boolean;
  /** Combi: nodo del paradero donde sube. */
  subida?: number;
  minutos: {
    /** A pie desde el origen hasta el paradero (solo combi). */
    pieInicio: number;
    /** Espera (combi) o tiempo de bajar o estacionar (taxi, auto). */
    transbordo: number;
    vehiculo: number;
    /** A pie desde la bajada hasta el destino. */
    pieFinal: number;
    total: number;
  };
  /** Costo que minimizó Dijkstra (2). */
  costo: number;
  /** Riesgo de la parte a pie (6). */
  riesgo: number;
  tramosPieInicio: number[];
  tramosVehiculo: number[];
  tramosPieFinal: number[];
};

const IGUALDAD = 1e-9;

/** Calcula el mejor viaje para la consulta. Devuelve null si no existe ninguna ruta. */
export const mejorViaje = (ctx: RedPreparada, consulta: Consulta, pesos?: PesosRed): Viaje | null => {
  const p = pesos ?? calcularPesos(ctx.red, consulta.condiciones, ctx.avenida);
  switch (consulta.condiciones.modo) {
    case "pie":
      return viajeAPie(ctx, consulta, p);
    case "combi":
      return viajeEnCombi(ctx, consulta, p);
    case "taxi":
    case "auto":
      return viajeEnVehiculo(ctx, consulta, p);
  }
};

const viajeAPie = (ctx: RedPreparada, consulta: Consulta, p: PesosRed): Viaje | null => {
  const busqueda = dijkstra(ctx.peatonal, [[consulta.origen, 0]], p.costoPie, { destino: consulta.destino });
  const camino = reconstruirCamino(busqueda, consulta.destino);
  if (!camino) return null;
  const minutos = sumarPorTramo(camino.tramos, p.tiempoPie);
  return {
    modo: "pie",
    bajada: consulta.destino,
    directo: true,
    minutos: { pieInicio: 0, transbordo: 0, vehiculo: 0, pieFinal: minutos, total: minutos },
    costo: busqueda.costo[consulta.destino]!,
    riesgo: riesgoRuta(camino.tramos, p),
    tramosPieInicio: [],
    tramosVehiculo: [],
    tramosPieFinal: camino.tramos,
  };
};

/** Camino a pie desde el nodo `desde` hasta el destino, usando la búsqueda hecha desde el destino. */
const caminoHaciaDestino = (busquedaDesdeDestino: ReturnType<typeof dijkstra>, desde: number): number[] =>
  reconstruirCamino(busquedaDesdeDestino, desde)?.tramos.reverse() ?? [];

const viajeEnVehiculo = (ctx: RedPreparada, consulta: Consulta, p: PesosRed): Viaje | null => {
  const { origen, destino, cerrados } = consulta;
  const minutosTransbordo = consulta.condiciones.modo === "auto" ? MINUTOS_ESTACIONAR : MINUTOS_BAJAR_TAXI;

  const aPie = dijkstra(ctx.peatonal, [[destino, 0]], p.costoPie);
  const enVehiculo = dijkstra(ctx.vehicular, [[origen, 0]], p.tiempoVeh, { cerrados });

  // El destino va primero: ante un empate se prefiere bajar en la puerta.
  const candidatos = [destino, ...(consulta.candidatos ?? []).filter((c) => c !== destino)];
  let mejor = -1;
  let mejorCosto = Infinity;
  for (const punto of candidatos) {
    const costo = enVehiculo.costo[punto]! + minutosTransbordo + aPie.costo[punto]!;
    if (costo < mejorCosto - IGUALDAD) {
      mejorCosto = costo;
      mejor = punto;
    }
  }
  if (mejor === -1) return null;

  const tramosVehiculo = reconstruirCamino(enVehiculo, mejor)!.tramos;
  const tramosPieFinal = caminoHaciaDestino(aPie, mejor);
  const vehiculo = sumarPorTramo(tramosVehiculo, p.tiempoVeh);
  const pieFinal = sumarPorTramo(tramosPieFinal, p.tiempoPie);
  return {
    modo: consulta.condiciones.modo,
    bajada: mejor,
    directo: mejor === destino,
    minutos: { pieInicio: 0, transbordo: minutosTransbordo, vehiculo, pieFinal, total: vehiculo + minutosTransbordo + pieFinal },
    costo: mejorCosto,
    riesgo: riesgoRuta(tramosPieFinal, p),
    tramosPieInicio: [],
    tramosVehiculo,
    tramosPieFinal,
  };
};

/** Arco vehicular más rápido de u a v; -1 si no existe. */
const arcoEntre = (g: Grafo, u: number, v: number, tiempo: Float64Array): number => {
  let mejor = -1;
  for (let i = g.inicio[u]!; i < g.inicio[u + 1]!; i++) {
    const tramo = g.tramo[i]!;
    if (g.vecino[i] === v && (mejor === -1 || tiempo[tramo]! < tiempo[mejor]!)) mejor = tramo;
  }
  return mejor;
};

/** Tramos del recorrido de la línea, en orden. Falla si el recorrido no es continuo. */
export const tramosDeLinea = (ctx: RedPreparada, linea: Linea, tiempo: Float64Array): number[] =>
  linea.recorrido.slice(1).map((v, i) => {
    const u = linea.recorrido[i]!;
    const tramo = arcoEntre(ctx.vehicular, u, v, tiempo);
    if (tramo === -1) throw new Error(`La línea ${linea.nombre} no es continua entre los nodos ${u} y ${v}`);
    return tramo;
  });

const viajeEnCombi = (ctx: RedPreparada, consulta: Consulta, p: PesosRed): Viaje | null => {
  const { linea, origen, destino, cerrados } = consulta;
  if (!linea) throw new Error("Un viaje en combi necesita su línea");
  const tramos = tramosDeLinea(ctx, linea, p.tiempoVeh);

  // acumulado[i]: minutos desde el inicio de la línea hasta la posición i.
  // bloqueado[i]: cantidad de tramos cerrados antes de la posición i (si cambia entre i y j, no se puede ir).
  const acumulado = [0];
  const bloqueado = [0];
  tramos.forEach((tramo, i) => {
    acumulado.push(acumulado[i]! + p.tiempoVeh[tramo]!);
    bloqueado.push(bloqueado[i]! + (cerrados?.has(tramo) ? 1 : 0));
  });

  const desdeOrigen = dijkstra(ctx.peatonal, [[origen, 0]], p.costoPie);
  const haciaDestino = dijkstra(ctx.peatonal, [[destino, 0]], p.costoPie);
  const espera = linea.frecuencia / 2;

  let mejor: { subida: number; bajada: number; costo: number } | null = null;
  for (const i of linea.paraderos) {
    const caminarHastaParadero = desdeOrigen.costo[linea.recorrido[i]!]!;
    if (caminarHastaParadero === Infinity) continue;
    for (const j of linea.paraderos) {
      if (j <= i || bloqueado[j] !== bloqueado[i]) continue;
      const costo = caminarHastaParadero + espera + (acumulado[j]! - acumulado[i]!) + haciaDestino.costo[linea.recorrido[j]!]!;
      if (!mejor || costo < mejor.costo - IGUALDAD) mejor = { subida: i, bajada: j, costo };
    }
  }
  if (!mejor || mejor.costo === Infinity) return null;

  const nodoSubida = linea.recorrido[mejor.subida]!;
  const nodoBajada = linea.recorrido[mejor.bajada]!;
  const tramosPieInicio = reconstruirCamino(desdeOrigen, nodoSubida)!.tramos;
  const tramosVehiculo = tramos.slice(mejor.subida, mejor.bajada);
  const tramosPieFinal = caminoHaciaDestino(haciaDestino, nodoBajada);
  const pieInicio = sumarPorTramo(tramosPieInicio, p.tiempoPie);
  const vehiculo = sumarPorTramo(tramosVehiculo, p.tiempoVeh);
  const pieFinal = sumarPorTramo(tramosPieFinal, p.tiempoPie);
  return {
    modo: "combi",
    bajada: nodoBajada,
    subida: nodoSubida,
    directo: nodoBajada === destino,
    minutos: { pieInicio, transbordo: espera, vehiculo, pieFinal, total: pieInicio + espera + vehiculo + pieFinal },
    costo: mejor.costo,
    riesgo: riesgoRuta([...tramosPieInicio, ...tramosPieFinal], p),
    tramosPieInicio,
    tramosVehiculo,
    tramosPieFinal,
  };
};
