// Utilidades compartidas por las pruebas: redes pequeñas hechas a mano y la red real del sector.
import path from "node:path";
import { prepararRed, type RedPreparada } from "../src/nucleo/contexto.ts";
import type { Condiciones } from "../src/nucleo/costos.ts";
import { leerRed, type Coordenada, type Red, type Tramo } from "../src/nucleo/red.ts";

export const RUTA_RED = path.join(import.meta.dirname, "..", "datos", "red.json");

let redReal: RedPreparada | null = null;
/** Red real (6645 nodos), preparada una sola vez para todas las pruebas. */
export const redDelSector = (): RedPreparada => (redReal ??= prepararRed(leerRed(RUTA_RED)));

/** Plaza de la Constitución, centro de Huancayo. */
export const CENTRO = { lat: -12.0686, lon: -75.2103 };
export const UPLA = "Universidad Peruana Los Andes";

type TramoSimple = Pick<Tramo, "u" | "v" | "largo"> & Partial<Tramo>;

/**
 * Red pequeña para pruebas. Los nodos van sobre una recta (la posición solo sirve para ubicar);
 * cada tramo usa por defecto una calle residencial de doble sentido, apta para vehículos y peatones.
 */
export const redPequena = (cantidadNodos: number, tramos: TramoSimple[]): Red => ({
  fuente: "prueba",
  nodos: Array.from({ length: cantidadNodos }, (_, i): Coordenada => [-12.05, -75.2 + i * 0.001]),
  tramos: tramos.map((t, id) => ({
    id,
    tipo: "residential",
    nombre: `T${id}`,
    sentido: "ambos",
    veh: true,
    pie: true,
    escaleras: false,
    superficie: "asphalt",
    geom: [],
    ...t,
  })),
  lugares: [],
});

/** Condiciones neutras: fuera de hora punta, sin lluvia, perfil rápido. */
export const condiciones = (cambios: Partial<Condiciones> = {}): Condiciones => ({
  minuto: 10 * 60,
  lluvia: "sin",
  perfil: "rapida",
  modo: "taxi",
  ...cambios,
});
