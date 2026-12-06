// Tipos de la red vial y lectura de datos/red.json.
// Responsable: Alessandro Villogas (grafo).
//
// red.json se generó desde OpenStreetMap: cada calle se cortó en sus intersecciones,
// así que cada tramo une dos nodos (u y v) y su id es igual a su posición en la lista.
import fs from "node:fs";

/** Coordenada [latitud, longitud] en grados. */
export type Coordenada = [lat: number, lon: number];

export type Sentido = "ambos" | "ida";

export type Tramo = {
  id: number;
  /** Nodo de inicio. Si el sentido es "ida", los vehículos solo van de u a v. */
  u: number;
  v: number;
  /** Longitud en metros. */
  largo: number;
  /** Etiqueta highway de OpenStreetMap: trunk, primary, residential, footway, steps... */
  tipo: string;
  nombre: string;
  sentido: Sentido;
  /** Pueden pasar vehículos. */
  veh: boolean;
  /** Pueden pasar peatones. */
  pie: boolean;
  escaleras: boolean;
  /** Etiqueta surface de OpenStreetMap; vacía si no se registró. */
  superficie: string;
  geom: Coordenada[];
};

export type TipoLugar = "paradero" | "estacionamiento" | "universidad";

export type Lugar = {
  tipo: TipoLugar;
  nombre: string;
  lat: number;
  lon: number;
};

export type Red = {
  fuente: string;
  nodos: Coordenada[];
  tramos: Tramo[];
  lugares: Lugar[];
};

export const leerRed = (ruta: string): Red => {
  const red: Red = JSON.parse(fs.readFileSync(ruta, "utf8"));
  const desordenado = red.tramos.findIndex((tramo, i) => tramo.id !== i);
  if (desordenado !== -1) throw new Error(`red.json: el tramo en la posición ${desordenado} no tiene id ${desordenado}`);
  return red;
};
