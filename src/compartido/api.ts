// Tipos de la API HTTP local que comparten el servidor y la página web.
// Responsable: Jhonstyn Vega (interfaz), con Alessandro Villogas (servidor).
//
//   GET  /api/mapa  -> Mapa          la red para dibujarla en SVG
//   POST /api/plan  -> RespuestaPlan  hora de salida, ruta y punto de bajada
//   GET  /api/campus -> RespuestaCampus llegada colectiva con población simulada

import type { Lluvia, Modo, Perfil } from "../nucleo/parametros.ts";

export type { Lluvia, Modo, Perfil };

/** Clase de dibujo de un tramo: vía principal, vía local o pasaje peatonal. */
export type ClaseTramo = "principal" | "local" | "peatonal";

export type TramoMapa = {
  id: number;
  clase: ClaseTramo;
  nombre: string;
  /** Coordenadas aplanadas: lat0, lon0, lat1, lon1, ... */
  puntos: number[];
};

export type LugarMapa = {
  nombre: string;
  tipo: "paradero" | "estacionamiento" | "universidad";
  lat: number;
  lon: number;
};

export type Mapa = {
  limites: { latMin: number; latMax: number; lonMin: number; lonMax: number };
  tramos: TramoMapa[];
  lugares: LugarMapa[];
  /** Destinos que se pueden elegir (universidades con nombre). */
  destinos: string[];
  /** Líneas de combi cargadas desde datos/lineas_combi.json (vacío si no hay). */
  lineas: string[];
  atribucion: string;
};

export type PedidoPlan = {
  origen: { lat: number; lon: number };
  /** Nombre del lugar de destino, por ejemplo "Universidad Peruana Los Andes". */
  destino: string;
  /** Hora de entrada a clase, "hh:mm". */
  entrada: string;
  modo: Modo;
  perfil: Perfil;
  lluvia: Lluvia;
  /** Margen q; si no se indica, 1,15 (sin historial). */
  margen?: number;
  /** Ids de tramos cerrados. */
  cerrados?: number[];
  /** Línea de combi (obligatoria si modo = "combi"). */
  linea?: string;
};

export type Coordenada = { lat: number; lon: number };

export type ViajeRespuesta = {
  salida: string;
  llegadaEstimada: string;
  minutos: { pieInicio: number; transbordo: number; vehiculo: number; pieFinal: number; total: number };
  riesgo: number;
  directo: boolean;
  subida: Coordenada | null;
  bajada: Coordenada;
  tramosPieInicio: number[];
  tramosVehiculo: number[];
  tramosPieFinal: number[];
  /** Calles por las que pasa el tramo en vehículo, en orden y sin repetir. */
  calles: string[];
};

export type ComparacionPerfil = { perfil: Perfil; minutos: number; riesgo: number };

export type RespuestaPlan =
  | {
      ok: true;
      entrada: string;
      margen: number;
      recomendada: ViajeRespuesta;
      habitual: ViajeRespuesta | null;
      aviso: { minutosAntes: number; causas: string[] } | null;
      /** Mismo viaje con cada perfil: cuánto cuesta en minutos ir más seguro. */
      perfiles: ComparacionPerfil[];
      origenUbicado: Coordenada;
      destinoUbicado: Coordenada;
    }
  | { ok: false; mensaje: string };

// Puntual Campus ------------------------------------------------------------------------------

export type TramoSaturado = { id: number; nombre: string; saturacion: number; volumen: number };

export type CruceExpuesto = { lat: number; lon: number; peatones: number; vehiculos: number; exposicion: number };

export type FranjaCampus = {
  /** Hora de entrada de la franja, 'HH:MM'. */
  hora: string;
  estudiantes: number;
  asignados: Record<Modo, number>;
  sinRuta: number;
  minutosPerdidos: number;
  exposicion: number;
  /** Q4: los diez tramos más saturados. */
  saturados: TramoSaturado[];
  /** Pares [tramo, saturación] de los tramos con saturación de 0,8 o más, para colorear el mapa. */
  mapa: [number, number][];
  /** Los cinco cruces con más exposición. */
  cruces: CruceExpuesto[];
};

export type EscenarioCampus = {
  nombre: string;
  descripcion: string;
  /** Q5: minutos-vehículo perdidos por congestión en las tres franjas. */
  minutosPerdidos: number;
  /** Q5: exposición total de los cruces en las tres franjas. */
  exposicion: number;
  franjas: FranjaCampus[];
};

export type PuntoCriticoCampus = {
  tramo: number;
  nombre: string;
  usuarios: number;
  saturacion: number;
  minutosTotales: number;
  aumentoPorAfectado: number;
  sinRuta: number;
};

export type RespuestaCampus =
  | {
      ok: true;
      destino: string;
      /** La población es SIMULADA (supuestos del informe), no datos reales. */
      poblacion: { simulada: true; estudiantes: number; mezcla: Record<Modo, number>; zonas: number; semilla: number };
      escenarios: EscenarioCampus[];
      /** Puntos críticos de la franja de las 7:00 con entrada única. */
      criticos: PuntoCriticoCampus[];
      milisegundos: number;
    }
  | { ok: false; mensaje: string };
