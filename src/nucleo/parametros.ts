// Parámetros del modelo (Tablas IV y V del informe).
// Todos los valores son SUPUESTOS INICIALES declarados: se calibran con la bitácora y la encuesta.

export type Lluvia = "sin" | "ligera" | "intensa";
export type Perfil = "rapida" | "equilibrada" | "segura" | "accesible";
export type Modo = "pie" | "combi" | "taxi" | "auto";

/** Velocidad de referencia por tipo de vía, en km/h (Tabla V). */
export const VELOCIDAD_KMH: Readonly<Record<string, number>> = {
  trunk: 40,
  trunk_link: 40,
  primary: 35,
  primary_link: 35,
  secondary: 30,
  secondary_link: 30,
  tertiary: 30,
  tertiary_link: 30,
  residential: 20,
  unclassified: 20,
  service: 15,
  living_street: 10,
  track: 10,
};

/** Velocidad a pie: 4,8 km/h. */
export const VELOCIDAD_PIE_KMH = 4.8;

/** Capacidad por tipo de vía, en vehículos cada 15 minutos por sentido (Tabla V). */
export const CAPACIDAD: Readonly<Record<string, number>> = {
  trunk: 400,
  trunk_link: 400,
  primary: 350,
  primary_link: 350,
  secondary: 250,
  secondary_link: 250,
  tertiary: 200,
  tertiary_link: 200,
  residential: 100,
  unclassified: 100,
  service: 60,
  living_street: 40,
  track: 30,
};

/** Vías principales (avenidas): reciben el factor de hora punta mayor y tienen riesgo peatonal 1. */
export const VIAS_PRINCIPALES: ReadonlySet<string> = new Set([
  "trunk",
  "trunk_link",
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
]);

/** Vías solo peatonales: pasajes, veredas y escaleras. */
export const PASAJES: ReadonlySet<string> = new Set(["footway", "path", "pedestrian", "steps"]);

/** Superficies que se consideran sin pavimentar (perfil accesible). Sin dato se supone pavimentada. */
export const SIN_PAVIMENTAR: ReadonlySet<string> = new Set([
  "unpaved",
  "compacted",
  "ground",
  "dirt",
  "earth",
  "gravel",
  "fine_gravel",
  "grass",
  "sand",
  "mud",
]);

/** Horas punta en minutos desde la medianoche: 6:30–8:15, 12:30–14:00 y 17:30–19:30 (lunes a sábado). */
export const HORAS_PUNTA: ReadonlyArray<readonly [inicio: number, fin: number]> = [
  [6 * 60 + 30, 8 * 60 + 15],
  [12 * 60 + 30, 14 * 60],
  [17 * 60 + 30, 19 * 60 + 30],
];

/** Factor de hora punta F_h: solo para vehículos. */
export const FACTOR_PUNTA = { principal: 1.6, local: 1.25 } as const;

/** Factor de lluvia F_c para vehículos y para peatones. */
export const FACTOR_LLUVIA: Readonly<Record<Lluvia, { vehiculo: number; pie: number }>> = {
  sin: { vehiculo: 1.0, pie: 1.0 },
  ligera: { vehiculo: 1.15, pie: 1.05 },
  intensa: { vehiculo: 1.3, pie: 1.15 },
};

/** Factor de modo F_m: la combi para en sus paraderos. */
export const FACTOR_MODO: Readonly<Record<Modo, number>> = { pie: 1.0, combi: 1.25, taxi: 1.0, auto: 1.0 };

/** Peso de la seguridad λ por perfil. */
export const LAMBDA: Readonly<Record<Perfil, number>> = { rapida: 0, equilibrada: 0.5, segura: 1, accesible: 0.5 };

/** Perfil accesible: multiplica el costo de las escaleras y de los tramos sin pavimentar. */
export const PENALIDAD_ACCESIBLE = { escaleras: 10, sinPavimentar: 1.5 } as const;

/** Antes de esta hora los pasajes peatonales tienen riesgo 1 (seguridad personal). */
export const HORA_PASAJES_RIESGOSOS = 6 * 60;

/** Riesgo de un tramo reportado como peligroso (evento_vial de tipo riesgo). */
export const RIESGO_REPORTADO = 2;

/** Costo mínimo de un tramo, en minutos: garantiza costos positivos para Dijkstra. */
export const COSTO_MINIMO = 0.01;

/** Tiempo de transbordo, en minutos: bajar del taxi y estacionar el auto (supuestos). */
export const MINUTOS_BAJAR_TAXI = 0.5;
export const MINUTOS_ESTACIONAR = 3;

/** Hora de salida: colchón B, margen sin historial, viajes mínimos para usar el P80 y ventana de búsqueda. */
export const COLCHON_MIN = 5;
export const MARGEN_SIN_HISTORIAL = 1.15;
export const VIAJES_MINIMOS = 10;
export const PERCENTIL_MARGEN = 0.8;
export const VENTANA_BUSQUEDA_MIN = 120;
export const MINUTOS_POR_FRANJA = 15;

/** Si la salida recomendada es esta cantidad de minutos o más temprana que la habitual, se avisa. */
export const MINUTOS_PARA_AVISO = 5;

/** Cálculo básico con el que se compara Puntual: camino más corto a velocidad fija, sin hora ni lluvia. */
export const VELOCIDAD_BASICA_KMH = 20;

/** Validación: con esta parte de los viajes (los más antiguos) se aprende q; el resto sirve de prueba. */
export const FRACCION_CALIBRACION = 0.7;

/** Función BPR: t = t0 · (1 + ALFA · (x / κ)^BETA). */
export const BPR = { alfa: 0.15, beta: 4 } as const;

// ---------------------------------------------------------------------------------------------
// Puntual Campus (Tabla de la población simulada del informe). Supuestos hasta tener la encuesta.

/** Capacidad de un tipo de vía que no figura en CAPACIDAD (veh/15 min por sentido). */
export const CAPACIDAD_POR_DEFECTO = 100;

/** Tráfico de fondo en hora punta, como fracción de la capacidad de cada sentido. */
export const FONDO = { principal: 0.7, local: 0.4 } as const;

/** Pasajeros por vehículo: cada estudiante en taxi suma 1/1,5 vehículos y en auto 1/1,2. */
export const OCUPACION = { taxi: 1.5, auto: 1.2 } as const;

/** Mezcla de modos de la población simulada. */
export const MEZCLA_MODOS: Readonly<Record<Modo, number>> = { combi: 0.45, taxi: 0.25, auto: 0.1, pie: 0.2 };

/** Estudiantes simulados que entran a las 7:00. */
export const ESTUDIANTES_SIMULADOS = 1500;

/** Zonas de origen: celdas de 250 m, a más de 0,5 km del destino; quien va a pie, a menos de 2 km. */
export const LADO_ZONA_M = 250;
export const DISTANCIA_MINIMA_ORIGEN_M = 500;
export const DISTANCIA_MAXIMA_A_PIE_M = 2000;

/** Asignación incremental en K grupos. */
export const GRUPOS_ASIGNACION = 4;

/** Puntos críticos por cierre: se prueban los tramos de mayor carga. */
export const TRAMOS_CRITICOS_A_PROBAR = 10;
