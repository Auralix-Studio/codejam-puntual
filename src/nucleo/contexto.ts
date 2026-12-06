// Red lista para calcular: grafos, componente fuerte y ubicación de lugares en el grafo.
// Responsable: Alessandro Villogas (grafo e integración).
import { nodosDeAvenida } from "./costos.ts";
import { componenteFuerteMayor, grado, grafoPeatonal, grafoVehicular, nodoMasCercano, type Grafo } from "./grafo.ts";
import type { Red, TipoLugar } from "./red.ts";

export type RedPreparada = {
  red: Red;
  vehicular: Grafo;
  peatonal: Grafo;
  /** 1 si el nodo está en la componente fuertemente conexa más grande del grafo vehicular. */
  componente: Uint8Array;
  /** 1 si el nodo es extremo de una vía principal. */
  avenida: Uint8Array;
};

export const prepararRed = (red: Red): RedPreparada => {
  const vehicular = grafoVehicular(red);
  return {
    red,
    vehicular,
    peatonal: grafoPeatonal(red),
    componente: componenteFuerteMayor(vehicular),
    avenida: nodosDeAvenida(red),
  };
};

/** El nodo sirve para subir o bajar de un vehículo y seguir a pie. */
export const esPuntoDeTransbordo = (ctx: RedPreparada, nodo: number): boolean =>
  ctx.componente[nodo] === 1 && grado(ctx.peatonal, nodo) > 0;

/** Nodo para una zona de origen o un destino: accesible en vehículo (componente fuerte) y a pie. */
export const ubicar = (ctx: RedPreparada, lat: number, lon: number): number =>
  nodoMasCercano(ctx.red, lat, lon, (nodo) => esPuntoDeTransbordo(ctx, nodo));

/** Nodo solo peatonal más cercano (para quien va a pie todo el camino). */
export const ubicarPeatonal = (ctx: RedPreparada, lat: number, lon: number): number =>
  nodoMasCercano(ctx.red, lat, lon, (nodo) => grado(ctx.peatonal, nodo) > 0);

/** Ubica los lugares de los tipos pedidos (paraderos, estacionamientos) como puntos de bajada, sin repetir nodos. */
export const puntosDeBajada = (ctx: RedPreparada, tipos: readonly TipoLugar[]): number[] => {
  const nodos = ctx.red.lugares.filter((l) => tipos.includes(l.tipo)).map((l) => ubicar(ctx, l.lat, l.lon));
  return [...new Set(nodos)];
};

/** Busca un lugar por su nombre (por ejemplo, "Universidad Peruana Los Andes") y devuelve su nodo. */
export const ubicarLugar = (ctx: RedPreparada, nombre: string): number => {
  const lugar = ctx.red.lugares.find((l) => l.nombre === nombre);
  if (!lugar) throw new Error(`No existe el lugar "${nombre}" en la red`);
  return ubicar(ctx, lugar.lat, lugar.lon);
};
