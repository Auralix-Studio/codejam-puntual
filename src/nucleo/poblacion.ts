// Zonas de origen y población simulada de Puntual Campus.
// Responsable: Alessandro Villogas (campus), con Maricielo Cerrón (datos).
//
// Hasta tener la encuesta, la población es SIMULADA con los supuestos de la tabla del informe:
// N estudiantes, una mezcla de modos y orígenes al azar en zonas de 250 m. Una semilla fija hace
// que la simulación sea reproducible: con la misma semilla sale siempre la misma población.
// Nunca se guarda una dirección: cada estudiante solo tiene su zona.
import { esPuntoDeTransbordo, type RedPreparada } from "./contexto.ts";
import { distanciaMetros, grado, nodoMasCercano } from "./grafo.ts";
import {
  DISTANCIA_MAXIMA_A_PIE_M,
  DISTANCIA_MINIMA_ORIGEN_M,
  ESTUDIANTES_SIMULADOS,
  LADO_ZONA_M,
  MEZCLA_MODOS,
  type Modo,
} from "./parametros.ts";

export type Zona = {
  nombre: string;
  lat: number;
  lon: number;
  /** Nodo donde sube al vehículo (componente fuerte y peatonal). */
  nodoVehiculo: number;
  /** Nodo peatonal para quien camina todo el trayecto. */
  nodoPeatonal: number;
};

export type Estudiante = { modo: Modo; zona: number; nodo: number };

export type OpcionesPoblacion = {
  cantidad?: number;
  mezcla?: Readonly<Record<Modo, number>>;
  semilla?: number;
};

const METROS_POR_GRADO_LAT = 110_574;

/**
 * Divide el área en celdas de LADO_ZONA_M metros y conserva las que tienen calles: el nodo de
 * transbordo más cercano a su centro queda dentro de la celda (a menos de medio lado y un poco más).
 */
export const zonasDelSector = (ctx: RedPreparada, lado = LADO_ZONA_M): Zona[] => {
  const lats = ctx.red.nodos.map(([lat]) => lat);
  const lons = ctx.red.nodos.map(([, lon]) => lon);
  const latMin = Math.min(...lats);
  const latMax = Math.max(...lats);
  const lonMin = Math.min(...lons);
  const lonMax = Math.max(...lons);
  const pasoLat = lado / METROS_POR_GRADO_LAT;
  const pasoLon = lado / (111_320 * Math.cos((((latMin + latMax) / 2) * Math.PI) / 180));

  const zonas: Zona[] = [];
  for (let fila = 0; latMax - (fila + 0.5) * pasoLat > latMin; fila++) {
    for (let columna = 0; lonMin + (columna + 0.5) * pasoLon < lonMax; columna++) {
      const lat = latMax - (fila + 0.5) * pasoLat;
      const lon = lonMin + (columna + 0.5) * pasoLon;
      const nodoVehiculo = nodoMasCercano(ctx.red, lat, lon, (n) => esPuntoDeTransbordo(ctx, n));
      const [latNodo, lonNodo] = ctx.red.nodos[nodoVehiculo]!;
      if (distanciaMetros(lat, lon, latNodo, lonNodo) > lado * 0.75) continue; // celda sin calles
      const nodoPeatonal = nodoMasCercano(ctx.red, lat, lon, (n) => grado(ctx.peatonal, n) > 0);
      zonas.push({ nombre: `Z-${fila}-${columna}`, lat, lon, nodoVehiculo, nodoPeatonal });
    }
  }
  return zonas;
};

/** Generador pseudoaleatorio con semilla (mulberry32): rápido y reproducible. */
export const crearAzar = (semilla: number): (() => number) => {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Cantidad exacta de estudiantes por modo: redondea y reparte el sobrante a las fracciones mayores. */
export const cantidadesPorModo = (total: number, mezcla: Readonly<Record<Modo, number>>): Record<Modo, number> => {
  const modos = Object.keys(mezcla) as Modo[];
  const suma = modos.reduce((s, m) => s + mezcla[m], 0);
  const exactas = modos.map((m) => (total * mezcla[m]) / suma);
  const cantidades = exactas.map(Math.floor);
  let faltan = total - cantidades.reduce((s, c) => s + c, 0);
  const orden = exactas.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of orden) {
    if (faltan-- <= 0) break;
    cantidades[i]!++;
  }
  return Object.fromEntries(modos.map((m, i) => [m, cantidades[i]!])) as Record<Modo, number>;
};

/**
 * Población simulada hacia el nodo destino. Los orígenes son zonas a más de 0,5 km del destino;
 * quien va a pie sale de una zona a menos de 2 km. El orden final es aleatorio, para que al
 * dividirla en grupos o en franjas cada parte tenga la misma mezcla de modos.
 */
export const generarPoblacion = (ctx: RedPreparada, zonas: readonly Zona[], destino: number, opciones: OpcionesPoblacion = {}): Estudiante[] => {
  const azar = crearAzar(opciones.semilla ?? 2026);
  const [latD, lonD] = ctx.red.nodos[destino]!;
  const distancia = zonas.map((z) => distanciaMetros(z.lat, z.lon, latD, lonD));
  const lejanas = zonas.map((_, i) => i).filter((i) => distancia[i]! > DISTANCIA_MINIMA_ORIGEN_M);
  const cercanas = lejanas.filter((i) => distancia[i]! <= DISTANCIA_MAXIMA_A_PIE_M);
  if (lejanas.length === 0 || cercanas.length === 0) throw new Error("No hay zonas de origen válidas para la población");

  const cantidades = cantidadesPorModo(opciones.cantidad ?? ESTUDIANTES_SIMULADOS, opciones.mezcla ?? MEZCLA_MODOS);
  const elegir = (lista: readonly number[]): number => lista[Math.floor(azar() * lista.length)]!;
  const poblacion: Estudiante[] = [];
  for (const modo of Object.keys(cantidades) as Modo[]) {
    for (let k = 0; k < cantidades[modo]; k++) {
      const zona = elegir(modo === "pie" ? cercanas : lejanas);
      const z = zonas[zona]!;
      poblacion.push({ modo, zona, nodo: modo === "pie" ? z.nodoPeatonal : z.nodoVehiculo });
    }
  }
  // Mezcla de Fisher-Yates con la misma semilla.
  for (let i = poblacion.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [poblacion[i], poblacion[j]] = [poblacion[j]!, poblacion[i]!];
  }
  return poblacion;
};
