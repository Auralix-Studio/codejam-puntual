// Puntual Campus: llegada colectiva de estudiantes (Algoritmo 2 del informe) y puntos críticos.
// Responsable: Alessandro Villogas (campus y criticos), con revisión de los tres.
//
//   t_e(x_e) = t0_e · [1 + 0,15 · (x_e / κ_e)^4]       función BPR                       (7)
//   E_k = P_k · V_k                                     exposición en el cruce k           (8)
//
// Todos van al mismo destino U, así que no hace falta un Dijkstra por estudiante: sobre el grafo
// vehicular INVERTIDO se lanza una sola búsqueda cuyos orígenes son los puntos de bajada, cada uno
// con costo inicial C_tr(p) + C_pie(p, U). El resultado da, para cada nodo, el mejor camino hasta U
// y el punto de bajada que conviene. La asignación se hace en K grupos: después de cada grupo se
// actualizan los tiempos con BPR, y los grupos siguientes evitan lo que ya se saturó.
//
// La congestión depende del sentido: por eso aquí cada ARCO (un sentido de un tramo) tiene su
// propio volumen y su propio tiempo, a diferencia de Puntual Personal, que pesa por tramo.
import { type RedPreparada } from "./contexto.ts";
import { calcularPesos, kmhAMetrosPorMinuto } from "./costos.ts";
import { dijkstra, type ResultadoDijkstra } from "./dijkstra.ts";
import { grado, invertir, type Grafo } from "./grafo.ts";
import {
  BPR,
  CAPACIDAD,
  CAPACIDAD_POR_DEFECTO,
  COSTO_MINIMO,
  FONDO,
  GRUPOS_ASIGNACION,
  MINUTOS_BAJAR_TAXI,
  MINUTOS_ESTACIONAR,
  MINUTOS_POR_FRANJA,
  OCUPACION,
  TRAMOS_CRITICOS_A_PROBAR,
  VELOCIDAD_KMH,
  VIAS_PRINCIPALES,
  type Modo,
} from "./parametros.ts";
import type { Estudiante } from "./poblacion.ts";

/** Red preparada para Campus: un arco por sentido, con su tiempo libre y su capacidad. */
export type RedCampus = {
  ctx: RedPreparada;
  /** Grafo vehicular invertido; su campo `tramo` guarda el número de ARCO (posición en el grafo vehicular). */
  inverso: Grafo;
  tramoDeArco: Int32Array;
  /** Nodo al que llega cada arco en el sentido real de circulación. */
  llegaA: Int32Array;
  /** Tiempo libre t0 de cada arco, en minutos (sin hora punta: la congestión la modela BPR). */
  t0: Float64Array;
  /** Capacidad κ de cada arco, en vehículos cada 15 minutos. */
  capacidad: Float64Array;
  /** Tráfico de fondo de cada arco en hora punta. */
  fondo: Float64Array;
  /** Arcos de cada tramo (uno o dos). */
  arcosDeTramo: number[][];
};

export const prepararCampus = (ctx: RedPreparada): RedCampus => {
  const g = ctx.vehicular;
  const arcos = g.vecino.length;
  const numerados: Grafo = { n: g.n, inicio: g.inicio, vecino: g.vecino, tramo: Int32Array.from({ length: arcos }, (_, i) => i) };
  const t0 = new Float64Array(arcos);
  const capacidad = new Float64Array(arcos);
  const fondo = new Float64Array(arcos);
  const arcosDeTramo: number[][] = ctx.red.tramos.map(() => []);
  for (let a = 0; a < arcos; a++) {
    const t = ctx.red.tramos[g.tramo[a]!]!;
    t0[a] = Math.max(COSTO_MINIMO, t.largo / kmhAMetrosPorMinuto(VELOCIDAD_KMH[t.tipo] ?? 20));
    capacidad[a] = CAPACIDAD[t.tipo] ?? CAPACIDAD_POR_DEFECTO;
    fondo[a] = capacidad[a]! * (VIAS_PRINCIPALES.has(t.tipo) ? FONDO.principal : FONDO.local);
    arcosDeTramo[t.id]!.push(a);
  }
  return { ctx, inverso: invertir(numerados), tramoDeArco: g.tramo, llegaA: g.vecino, t0, capacidad, fondo, arcosDeTramo };
};

/** Ecuación (7): tiempo del arco con volumen x y capacidad κ. */
export const bpr = (t0: number, volumen: number, capacidad: number): number => t0 * (1 + BPR.alfa * (volumen / capacidad) ** BPR.beta);

const tiemposBpr = (rc: RedCampus, volumen: Float64Array): Float64Array =>
  rc.t0.map((t0, a) => bpr(t0, volumen[a]!, rc.capacidad[a]!));

// ---------------------------------------------------------------------------------------------

export type ConfigCampus = {
  destino: number;
  candidatosTaxi: readonly number[];
  candidatosAuto: readonly number[];
  /** Paraderos donde puede bajar quien va en combi (mientras no haya líneas mapeadas, los de OpenStreetMap). */
  paraderosCombi: readonly number[];
  /** Tramos cerrados al tránsito vehicular. */
  cerrados?: ReadonlySet<number>;
  grupos?: number;
};

/** Lo que se necesita para seguir a pie hasta el destino: árbol de la búsqueda peatonal desde U. */
type Caminata = { busqueda: ResultadoDijkstra; minutos: Float64Array };

/** Búsqueda peatonal desde el destino (perfil equilibrado, sin lluvia, a la hora de la franja). */
const caminarAlDestino = (rc: RedCampus, destino: number, minuto: number): Caminata => {
  const pesos = calcularPesos(rc.ctx.red, { minuto, lluvia: "sin", perfil: "equilibrada", modo: "pie" }, rc.ctx.avenida);
  const busqueda = dijkstra(rc.ctx.peatonal, [[destino, 0]], pesos.costoPie);
  // Minutos reales a pie (no costo) desde cada nodo, en orden de costo creciente: el previo ya está calculado.
  const orden = Array.from({ length: busqueda.costo.length }, (_, i) => i)
    .filter((i) => busqueda.costo[i]! < Infinity)
    .sort((a, b) => busqueda.costo[a]! - busqueda.costo[b]!);
  const minutos = new Float64Array(busqueda.costo.length).fill(Infinity);
  for (const nodo of orden) {
    const previo = busqueda.previo[nodo]!;
    minutos[nodo] = previo === -1 ? 0 : minutos[previo]! + pesos.tiempoPie[busqueda.tramoPrevio[nodo]!]!;
  }
  return { busqueda, minutos };
};

/** Suma un peatón en cada nodo del camino a pie desde `nodo` hasta el destino. */
const sumarPeatones = (caminata: Caminata, nodo: number, peatones: Float64Array): void => {
  for (let n = nodo; n !== -1; n = caminata.busqueda.previo[n]!) peatones[n]!++;
};

const arcosCerrados = (rc: RedCampus, cerrados: ReadonlySet<number> | undefined): Set<number> => {
  const arcos = new Set<number>();
  for (const tramo of cerrados ?? []) for (const a of rc.arcosDeTramo[tramo] ?? []) arcos.add(a);
  return arcos;
};

type ModoVehiculo = "taxi" | "auto";

/** Búsqueda inversa de varios orígenes: el mejor camino de cada nodo hasta U para un modo. */
const buscarHaciaDestino = (
  rc: RedCampus,
  config: ConfigCampus,
  caminata: Caminata,
  modo: ModoVehiculo,
  tiempo: Float64Array,
  cerrados: ReadonlySet<number>,
): ResultadoDijkstra => {
  const transbordo = modo === "auto" ? MINUTOS_ESTACIONAR : MINUTOS_BAJAR_TAXI;
  const candidatos = new Set([config.destino, ...(modo === "auto" ? config.candidatosAuto : config.candidatosTaxi)]);
  const origenes: [number, number][] = [];
  for (const p of candidatos) {
    const aPie = caminata.busqueda.costo[p]!;
    if (aPie < Infinity) origenes.push([p, transbordo + aPie]);
  }
  return dijkstra(rc.inverso, origenes, tiempo, { cerrados });
};

/** Recorrido de un estudiante en vehículo: arcos usados, punto de bajada y minutos totales. */
type Recorrido = { arcos: number[]; bajada: number; minutos: number };

const recorrer = (busqueda: ResultadoDijkstra, desde: number, tiempo: Float64Array, caminata: Caminata, modo: ModoVehiculo): Recorrido | null => {
  if (busqueda.costo[desde] === Infinity) return null;
  const arcos: number[] = [];
  let minutos = 0;
  let n = desde;
  while (busqueda.previo[n] !== -1) {
    const arco = busqueda.tramoPrevio[n]!; // en el grafo invertido, el arco real n -> previo[n]
    arcos.push(arco);
    minutos += tiempo[arco]!;
    n = busqueda.previo[n]!;
  }
  minutos += (modo === "auto" ? MINUTOS_ESTACIONAR : MINUTOS_BAJAR_TAXI) + caminata.minutos[n]!;
  return { arcos, bajada: n, minutos };
};

/** Paradero de bajada de la combi: el de menor costo a pie hasta el destino. */
const paraderoDeBajada = (config: ConfigCampus, caminata: Caminata): number | null => {
  let mejor: number | null = null;
  for (const p of config.paraderosCombi) {
    if (caminata.busqueda.costo[p]! < Infinity && (mejor === null || caminata.busqueda.costo[p]! < caminata.busqueda.costo[mejor]!)) mejor = p;
  }
  return mejor;
};

export type ResultadoFranja = {
  /** Minuto de entrada de la franja (por ejemplo 420 = 7:00). */
  entrada: number;
  estudiantes: number;
  /** Volumen total de cada arco (fondo + estudiantes), en vehículos por franja de 15 min. */
  volumen: Float64Array;
  /** Tiempo final de cada arco con BPR. */
  tiempo: Float64Array;
  /** Estudiantes en vehículo cuya ruta usa cada tramo. */
  carga: Int32Array;
  /** Peatones que pasan por cada nodo. */
  peatones: Float64Array;
  asignados: Record<Modo, number>;
  sinRuta: number;
  /** Σ x·(t − t0) sobre todos los arcos: minutos-vehículo perdidos por congestión (Q5). */
  minutosPerdidos: number;
  /** Estudiantes en taxi o auto de la franja (para los puntos críticos). */
  enVehiculo: Estudiante[];
};

/**
 * Algoritmo 2: asigna los estudiantes de una franja en K grupos sobre el tráfico de fondo.
 * @param entrada minuto de entrada; los estudiantes ocupan la red en los 15 minutos anteriores
 */
export const simularFranja = (rc: RedCampus, estudiantes: readonly Estudiante[], entrada: number, config: ConfigCampus): ResultadoFranja => {
  const volumen = Float64Array.from(rc.fondo);
  const carga = new Int32Array(rc.ctx.red.tramos.length);
  const peatones = new Float64Array(rc.ctx.red.nodos.length);
  const asignados: Record<Modo, number> = { pie: 0, combi: 0, taxi: 0, auto: 0 };
  let sinRuta = 0;
  const cerrados = arcosCerrados(rc, config.cerrados);
  const caminata = caminarAlDestino(rc, config.destino, entrada - MINUTOS_POR_FRANJA);
  const paradero = paraderoDeBajada(config, caminata);

  const k = Math.max(1, config.grupos ?? GRUPOS_ASIGNACION);
  const tamano = Math.ceil(estudiantes.length / k);
  for (let inicio = 0; inicio < estudiantes.length; inicio += tamano) {
    const grupo = estudiantes.slice(inicio, inicio + tamano);
    const tiempo = tiemposBpr(rc, volumen); // tiempos con lo asignado hasta el grupo anterior
    const busquedas = new Map<ModoVehiculo, ResultadoDijkstra>();
    for (const e of grupo) {
      if (e.modo === "pie" || e.modo === "combi") {
        const desde = e.modo === "pie" ? e.nodo : paradero;
        if (desde === null || caminata.busqueda.costo[desde] === Infinity) {
          sinRuta++;
          continue;
        }
        sumarPeatones(caminata, desde, peatones);
        asignados[e.modo]++;
        continue;
      }
      let busqueda = busquedas.get(e.modo);
      if (!busqueda) {
        busqueda = buscarHaciaDestino(rc, config, caminata, e.modo, tiempo, cerrados);
        busquedas.set(e.modo, busqueda);
      }
      const r = recorrer(busqueda, e.nodo, tiempo, caminata, e.modo);
      if (!r) {
        sinRuta++;
        continue;
      }
      const vehiculos = 1 / OCUPACION[e.modo];
      const usados = new Set<number>();
      for (const a of r.arcos) {
        volumen[a]! += vehiculos;
        usados.add(rc.tramoDeArco[a]!);
      }
      for (const t of usados) carga[t]!++;
      sumarPeatones(caminata, r.bajada, peatones);
      asignados[e.modo]++;
    }
  }

  const tiempo = tiemposBpr(rc, volumen);
  let minutosPerdidos = 0;
  for (let a = 0; a < volumen.length; a++) minutosPerdidos += volumen[a]! * (tiempo[a]! - rc.t0[a]!);
  return {
    entrada,
    estudiantes: estudiantes.length,
    volumen,
    tiempo,
    carga,
    peatones,
    asignados,
    sinRuta,
    minutosPerdidos,
    enVehiculo: estudiantes.filter((e) => e.modo === "taxi" || e.modo === "auto"),
  };
};

// ---------------------------------------------------------------------------------------------
// Métricas por tramo y por cruce

/** Saturación de un tramo: la de su sentido más cargado (x / κ). */
export const saturacionDeTramo = (rc: RedCampus, r: ResultadoFranja, tramo: number): number =>
  Math.max(0, ...(rc.arcosDeTramo[tramo] ?? []).map((a) => r.volumen[a]! / rc.capacidad[a]!));

export type Cruce = { nodo: number; peatones: number; vehiculos: number; exposicion: number };

/**
 * Ecuación (8) en cada cruce: peatones que pasan por él por los vehículos que llegan a él en la
 * franja. Un cruce es un nodo donde se unen tres o más tramos peatonales.
 */
export const exposicionEnCruces = (rc: RedCampus, r: ResultadoFranja): Cruce[] => {
  const vehiculos = new Float64Array(rc.ctx.red.nodos.length);
  for (let a = 0; a < r.volumen.length; a++) vehiculos[rc.llegaA[a]!]! += r.volumen[a]!;
  const cruces: Cruce[] = [];
  for (let nodo = 0; nodo < vehiculos.length; nodo++) {
    const p = r.peatones[nodo]!;
    if (p > 0 && vehiculos[nodo]! > 0 && grado(rc.ctx.peatonal, nodo) >= 3) {
      cruces.push({ nodo, peatones: p, vehiculos: vehiculos[nodo]!, exposicion: p * vehiculos[nodo]! });
    }
  }
  return cruces.sort((a, b) => b.exposicion - a.exposicion);
};

// ---------------------------------------------------------------------------------------------
// Escenarios

export type Escenario = { nombre: string; descripcion: string; franjas: readonly { entrada: number; fraccion: number }[] };

export const ESCENARIO_UNICO: Escenario = {
  nombre: "unico",
  descripcion: "Todos entran a las 7:00",
  franjas: [
    { entrada: 420, fraccion: 1 },
    { entrada: 435, fraccion: 0 },
    { entrada: 450, fraccion: 0 },
  ],
};

export const ESCENARIO_ESCALONADO: Escenario = {
  nombre: "escalonado",
  descripcion: "Un tercio entra a las 7:00, otro a las 7:15 y otro a las 7:30",
  franjas: [
    { entrada: 420, fraccion: 1 / 3 },
    { entrada: 435, fraccion: 1 / 3 },
    { entrada: 450, fraccion: 1 / 3 },
  ],
};

export type ResultadoEscenario = {
  escenario: Escenario;
  franjas: ResultadoFranja[];
  minutosPerdidos: number;
  exposicion: number;
};

/** Reparte la población entre las franjas según sus fracciones (redondeo acumulado: la suma es exacta). */
export const repartirEnFranjas = <T>(poblacion: readonly T[], fracciones: readonly number[]): T[][] => {
  const partes: T[][] = [];
  let acumulada = 0;
  let desde = 0;
  for (const f of fracciones) {
    acumulada += f;
    const hasta = Math.min(poblacion.length, Math.round(acumulada * poblacion.length));
    partes.push(poblacion.slice(desde, hasta));
    desde = hasta;
  }
  return partes;
};

export const simularEscenario = (rc: RedCampus, poblacion: readonly Estudiante[], escenario: Escenario, config: ConfigCampus): ResultadoEscenario => {
  const partes = repartirEnFranjas(poblacion, escenario.franjas.map((f) => f.fraccion));
  const franjas = escenario.franjas.map((f, i) => simularFranja(rc, partes[i]!, f.entrada, config));
  return {
    escenario,
    franjas,
    minutosPerdidos: franjas.reduce((s, r) => s + r.minutosPerdidos, 0),
    exposicion: franjas.reduce((s, r) => s + exposicionEnCruces(rc, r).reduce((t, c) => t + c.exposicion, 0), 0),
  };
};

// ---------------------------------------------------------------------------------------------
// Puntos críticos

export type PuntoCritico = {
  tramo: number;
  /** Estudiantes en vehículo cuya ruta, con los tiempos finales de la franja, pasa por el tramo. */
  usuarios: number;
  /** Estudiantes que la asignación incremental cargó en el tramo. */
  carga: number;
  saturacion: number;
  /** Minutos que se suman en total, entre todos los estudiantes en vehículo, si el tramo se cierra. */
  minutosTotales: number;
  /** Aumento medio para quienes pasaban por el tramo, en minutos. */
  aumentoPorAfectado: number;
  /** Estudiantes que se quedan sin ruta al cerrarlo. */
  sinRuta: number;
};

type ViajeDeEstudiante = { minutos: number; tramos: Set<number> };

/** Viaje de cada estudiante en vehículo con los tiempos fijos de la franja y unos tramos cerrados. */
const viajesConCierres = (
  rc: RedCampus,
  r: ResultadoFranja,
  config: ConfigCampus,
  caminata: Caminata,
  cerrados: ReadonlySet<number>,
): Map<number, ViajeDeEstudiante> => {
  const arcos = arcosCerrados(rc, cerrados);
  const busquedas = new Map<ModoVehiculo, ResultadoDijkstra>();
  const viajes = new Map<number, ViajeDeEstudiante>();
  r.enVehiculo.forEach((e, i) => {
    const modo = e.modo as ModoVehiculo;
    let busqueda = busquedas.get(modo);
    if (!busqueda) {
      busqueda = buscarHaciaDestino(rc, config, caminata, modo, r.tiempo, arcos);
      busquedas.set(modo, busqueda);
    }
    const viaje = recorrer(busqueda, e.nodo, r.tiempo, caminata, modo);
    if (viaje) viajes.set(i, { minutos: viaje.minutos, tramos: new Set(viaje.arcos.map((a) => rc.tramoDeArco[a]!)) });
  });
  return viajes;
};

const normalizarCalle = (nombre: string): string =>
  nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Puntos críticos por cierre. Con los tiempos finales de la franja (ya congestionada) se traza la
 * ruta de cada estudiante en vehículo y se cuentan los que pasan por cada tramo. Se prueban los
 * tramos más usados, uno por calle: si dos tramos sin nombre o con el nombre escrito distinto
 * llevan exactamente a los mismos estudiantes, son cuadras seguidas del mismo corredor y cuentan
 * como uno. Para cada candidato se repite la búsqueda inversa con el tramo cerrado. Un tramo es
 * crítico si su cierre suma muchos minutos al conjunto: el ranking ordena por ese total.
 */
export const puntosCriticos = (rc: RedCampus, r: ResultadoFranja, config: ConfigCampus, cuantos = TRAMOS_CRITICOS_A_PROBAR): PuntoCritico[] => {
  const caminata = caminarAlDestino(rc, config.destino, r.entrada - MINUTOS_POR_FRANJA);
  const base = viajesConCierres(rc, r, config, caminata, config.cerrados ?? new Set());
  const usuarios = new Map<number, number[]>();
  for (const [i, viaje] of base) {
    for (const t of viaje.tramos) {
      const lista = usuarios.get(t);
      if (lista) lista.push(i);
      else usuarios.set(t, [i]);
    }
  }
  const candidatos: number[] = [];
  const calles = new Set<string>();
  const grupos = new Set<string>();
  for (const [t, lista] of Array.from(usuarios).sort((x, y) => y[1].length - x[1].length)) {
    if (candidatos.length >= cuantos) break;
    const calle = normalizarCalle(rc.ctx.red.tramos[t]!.nombre);
    const grupo = lista.join(",");
    if ((calle && calles.has(calle)) || grupos.has(grupo)) continue;
    if (calle) calles.add(calle);
    grupos.add(grupo);
    candidatos.push(t);
  }
  return candidatos
    .map((tramo) => {
      const conCierre = viajesConCierres(rc, r, config, caminata, new Set([...(config.cerrados ?? []), tramo]));
      let total = 0;
      let afectados = 0;
      let sumaAfectados = 0;
      let sinRuta = 0;
      for (const [i, antes] of base) {
        const despues = conCierre.get(i);
        if (!despues) {
          sinRuta++;
          continue;
        }
        const aumento = despues.minutos - antes.minutos;
        total += aumento;
        if (antes.tramos.has(tramo)) {
          afectados++;
          sumaAfectados += aumento;
        }
      }
      return {
        tramo,
        usuarios: usuarios.get(tramo)!.length,
        carga: r.carga[tramo]!,
        saturacion: saturacionDeTramo(rc, r, tramo),
        minutosTotales: total,
        aumentoPorAfectado: afectados > 0 ? sumaAfectados / afectados : 0,
        sinRuta,
      };
    })
    .sort((a, b) => b.minutosTotales - a.minutosTotales);
};
