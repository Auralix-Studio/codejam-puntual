// Carga las líneas de combi mapeadas en campo (datos/lineas_combi.json).
// Responsable: Alessandro Villogas (mapeo de líneas e integración).
//
// En campo se anotan solo algunos puntos de paso del recorrido y la ubicación de los paraderos.
// Aquí se completa el recorrido: entre cada par de puntos de paso se toma el camino vehicular más
// corto (Dijkstra con la longitud como peso), y cada paradero se ubica en el nodo más cercano del
// recorrido, respetando el orden de la línea.
//
// Formato del archivo:
// [
//   {
//     "nombre": "Línea X",
//     "frecuencia": 6,                              // minutos entre unidades (medidos en campo)
//     "puntosDePaso": [{ "lat": -12.06, "lon": -75.21 }, ...],
//     "paraderos":    [{ "lat": -12.06, "lon": -75.21 }, ...]
//   }
// ]
import fs from "node:fs";
import { esPuntoDeTransbordo, type RedPreparada } from "../nucleo/contexto.ts";
import { dijkstra, reconstruirCamino } from "../nucleo/dijkstra.ts";
import { distanciaMetros, nodoMasCercano } from "../nucleo/grafo.ts";
import type { Linea } from "../nucleo/transbordo.ts";

type Punto = { lat: number; lon: number };

export type LineaEnArchivo = {
  nombre: string;
  frecuencia: number;
  puntosDePaso: Punto[];
  paraderos: Punto[];
};

export const trazarLinea = (ctx: RedPreparada, archivo: LineaEnArchivo): Linea => {
  if (archivo.puntosDePaso.length < 2) throw new Error(`La línea ${archivo.nombre} necesita al menos dos puntos de paso`);
  if (!(archivo.frecuencia > 0)) throw new Error(`La línea ${archivo.nombre} necesita una frecuencia positiva`);

  const largo = Float64Array.from(ctx.red.tramos, (t) => t.largo);
  const pasos = archivo.puntosDePaso.map((p) => nodoMasCercano(ctx.red, p.lat, p.lon, (nodo) => ctx.componente[nodo] === 1));

  const recorrido = [pasos[0]!];
  for (let k = 1; k < pasos.length; k++) {
    const desde = pasos[k - 1]!;
    const hasta = pasos[k]!;
    if (desde === hasta) continue;
    const camino = reconstruirCamino(dijkstra(ctx.vehicular, [[desde, 0]], largo, { destino: hasta }), hasta);
    if (!camino) throw new Error(`La línea ${archivo.nombre}: no hay camino vehicular entre los puntos de paso ${k} y ${k + 1}`);
    recorrido.push(...camino.nodos.slice(1));
  }

  // Cada paradero va en la posición más cercana del recorrido, sin retroceder respecto del anterior.
  const paraderos: number[] = [];
  let desdePosicion = 0;
  for (const p of archivo.paraderos) {
    let mejor = -1;
    let mejorDistancia = Infinity;
    for (let i = desdePosicion; i < recorrido.length; i++) {
      const nodo = recorrido[i]!;
      if (!esPuntoDeTransbordo(ctx, nodo)) continue;
      const [lat, lon] = ctx.red.nodos[nodo]!;
      const d = distanciaMetros(p.lat, p.lon, lat, lon);
      if (d < mejorDistancia) {
        mejorDistancia = d;
        mejor = i;
      }
    }
    if (mejor === -1) throw new Error(`La línea ${archivo.nombre}: un paradero no se pudo ubicar en el recorrido`);
    if (paraderos.at(-1) !== mejor) paraderos.push(mejor);
    desdePosicion = mejor;
  }
  if (paraderos.length < 2) throw new Error(`La línea ${archivo.nombre} necesita al menos dos paraderos`);

  return { nombre: archivo.nombre, recorrido, paraderos, frecuencia: archivo.frecuencia };
};

/** Lee el archivo de líneas; si no existe, no hay líneas (la combi no se ofrece). */
export const cargarLineas = (ctx: RedPreparada, ruta: string): Map<string, Linea> => {
  const lineas = new Map<string, Linea>();
  if (!fs.existsSync(ruta)) return lineas;
  const archivo: LineaEnArchivo[] = JSON.parse(fs.readFileSync(ruta, "utf8"));
  for (const linea of archivo) lineas.set(linea.nombre, trazarLinea(ctx, linea));
  return lineas;
};
