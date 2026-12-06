// Carga en puntual.db los archivos que exporta la app de bitácora (bitacora_app).
// Responsable: Maricielo Cerrón (datos).
//
// Cada archivo trae un estudiante con alias y zona de 250 m, sus clases y sus viajes reales. Desde la
// versión 2, cada viaje puede traer su recorrido GPS y sus tramos (a pie, espera, vehículo). Al
// cargarlo se calcula, para cada viaje, lo que Puntual habría estimado (desde el punto real de salida
// hasta el punto real de llegada) y lo que daría el cálculo básico. En puntual.db se guardan los
// tramos con los nodos donde subió y bajó, pero nunca el recorrido ni el punto de partida (la casa).
// Cargar otra vez el mismo archivo reemplaza los datos: no los duplica.
import type { DatabaseSync } from "node:sqlite";
import { esPuntoDeTransbordo, ubicar, ubicarLugar, ubicarPeatonal, type RedPreparada } from "../nucleo/contexto.ts";
import { kmhAMetrosPorMinuto } from "../nucleo/costos.ts";
import { dijkstra } from "../nucleo/dijkstra.ts";
import { distanciaMetros, nodoMasCercano } from "../nucleo/grafo.ts";
import { aMinutos } from "../nucleo/horas.ts";
import {
  LADO_ZONA_M,
  MINUTOS_ESTACIONAR,
  VELOCIDAD_BASICA_KMH,
  VELOCIDAD_PIE_KMH,
  type Lluvia,
  type Modo,
  type Perfil,
} from "../nucleo/parametros.ts";
import type { Zona } from "../nucleo/poblacion.ts";
import { inicioDeFranja } from "../nucleo/salida.ts";
import { mejorViaje, type Linea } from "../nucleo/transbordo.ts";
import type { ViajeReal } from "../nucleo/validacion.ts";
import { consultaSql, enTransaccion } from "./datos.ts";

/** dia: 0 = lunes … 6 = domingo. */
export type ClaseBitacora = { id: string; curso: string; destino: string; dia: number; hora: string };
export type Punto = { lat: number; lon: number };
export type TipoTramo = "pie" | "espera" | "vehiculo";
export type Vehiculo = "combi" | "colectivo" | "taxi" | "auto" | "moto";
/** Tramo revisado en la app. inicio y fin en «HH:MM:SS». */
export type TramoBitacora = {
  tipo: TipoTramo;
  vehiculo?: Vehiculo;
  linea?: string;
  inicio: string;
  fin: string;
  metros: number;
  desde: Punto;
  hasta: Punto;
  lugar?: string;
};
export type ViajeBitacora = {
  clase: string;
  fecha: string;
  salida: string;
  llegada: string;
  modo: Modo;
  linea?: string;
  lluvia: Lluvia;
  bajoEn?: string;
  incidentes?: string;
  /** Versión 2: [lat, lon, segundos desde el inicio, precisión en m] por punto. */
  recorrido?: [number, number, number, number][];
  tramos?: TramoBitacora[];
};
export type PuntoLinea = { lat: number; lon: number; paradero: boolean };
export type LineaBitacora = { nombre: string; empresa?: string; frecuencia: number; puntos: PuntoLinea[] };
export type Aprendizaje = { fecha: string; necesitaba: string; fuente: string; hice: string; dificultad: string };
export type Bitacora = {
  alias: string;
  integrante: string;
  modo: Modo;
  perfil: Perfil;
  linea?: string;
  zona: { lat: number; lon: number } | null;
  clases: ClaseBitacora[];
  viajes: ViajeBitacora[];
  aprendizaje: Aprendizaje[];
  lineas: LineaBitacora[];
};

const MODOS: readonly string[] = ["pie", "combi", "taxi", "auto"];
const PERFILES: readonly string[] = ["rapida", "equilibrada", "segura", "accesible"];
const LLUVIAS: readonly string[] = ["sin", "ligera", "intensa"];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Más lejos que esto de una calle de la red, un punto GPS está fuera del área de estudio. */
const LEJOS_DE_LA_RED_M = 300;
const HORA_SEG = /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const TIPOS: readonly string[] = ["pie", "espera", "vehiculo"];
const VEHICULOS: readonly string[] = ["combi", "colectivo", "taxi", "auto", "moto"];
const FECHA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const exigir: (condicion: boolean, mensaje: string) => asserts condicion = (condicion, mensaje) => {
  if (!condicion) throw new Error(`Bitácora inválida: ${mensaje}`);
};
const esTexto = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";
const esNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const lista = (x: unknown, nombre: string): Record<string, unknown>[] => {
  exigir(Array.isArray(x) && x.every((e) => typeof e === "object" && e !== null), `«${nombre}» debe ser una lista`);
  return x as Record<string, unknown>[];
};

/** Revisa el archivo completo antes de tocar la base. Lanza un error con la causa exacta. */
export const validarBitacora = (datos: unknown): Bitacora => {
  exigir(typeof datos === "object" && datos !== null, "no es un objeto JSON");
  const b = datos as Record<string, unknown>;
  exigir(b.formato === "puntual-bitacora" && (b.version === 1 || b.version === 2), "el formato no es puntual-bitacora versión 1 o 2");
  exigir(b.consentimiento === true, "falta el consentimiento de la persona");
  exigir(esTexto(b.alias), "falta el alias");
  exigir(MODOS.includes(String(b.modo)), "modo habitual desconocido");
  exigir(PERFILES.includes(String(b.perfil)), "perfil desconocido");
  if (b.zona !== null) {
    const z = b.zona as Record<string, unknown> | undefined;
    exigir(esNumero(z?.lat) && esNumero(z?.lon), "la zona necesita lat y lon");
  }
  const ids = new Set<string>();
  for (const c of lista(b.clases, "clases")) {
    exigir(esTexto(c.id) && !ids.has(c.id), "cada clase necesita un id único");
    ids.add(c.id);
    exigir(esTexto(c.curso) && esTexto(c.destino), `la clase ${c.id} necesita curso y destino`);
    exigir(Number.isInteger(c.dia) && Number(c.dia) >= 0 && Number(c.dia) <= 6, `la clase ${c.id} tiene un día inválido`);
    exigir(HORA.test(String(c.hora)), `la clase ${c.id} tiene una hora inválida`);
  }
  for (const v of lista(b.viajes, "viajes")) {
    const nombre = `el viaje del ${v.fecha} ${v.salida}`;
    exigir(FECHA.test(String(v.fecha)), `${nombre}: fecha inválida`);
    exigir(HORA.test(String(v.salida)) && HORA.test(String(v.llegada)), `${nombre}: hora inválida`);
    exigir(String(v.llegada) > String(v.salida), `${nombre}: la llegada debe ser después de la salida`);
    exigir(ids.has(String(v.clase)), `${nombre}: su clase no existe`);
    exigir(MODOS.includes(String(v.modo)), `${nombre}: modo desconocido`);
    exigir(LLUVIAS.includes(String(v.lluvia)), `${nombre}: lluvia desconocida`);
    exigir(v.modo !== "combi" || esTexto(v.linea), `${nombre}: falta la línea de combi`);
    if (v.recorrido !== undefined) {
      exigir(
        Array.isArray(v.recorrido) && v.recorrido.every((p) => Array.isArray(p) && p.length === 4 && p.every(esNumero)),
        `${nombre}: el recorrido debe ser una lista de [lat, lon, segundos, precisión]`,
      );
    }
    if (v.tramos !== undefined) {
      let anterior = "";
      for (const tr of lista(v.tramos, "tramos")) {
        exigir(TIPOS.includes(String(tr.tipo)), `${nombre}: tipo de tramo desconocido`);
        exigir(HORA_SEG.test(String(tr.inicio)) && HORA_SEG.test(String(tr.fin)), `${nombre}: hora de tramo inválida`);
        exigir(String(tr.fin) >= String(tr.inicio) && String(tr.inicio) >= anterior, `${nombre}: los tramos no están en orden`);
        anterior = String(tr.fin);
        exigir(esNumero(tr.metros) && tr.metros >= 0, `${nombre}: metros inválidos en un tramo`);
        for (const p of [tr.desde, tr.hasta] as Record<string, unknown>[]) {
          exigir(esNumero(p?.lat) && esNumero(p?.lon), `${nombre}: un tramo necesita desde y hasta con lat y lon`);
        }
        if (tr.tipo === "vehiculo") {
          exigir(VEHICULOS.includes(String(tr.vehiculo)), `${nombre}: el tramo en vehículo no dice cuál`);
          exigir(!["combi", "colectivo"].includes(String(tr.vehiculo)) || esTexto(tr.linea), `${nombre}: falta la línea del tramo`);
        } else {
          exigir(tr.vehiculo === undefined, `${nombre}: solo un tramo en vehículo lleva vehículo`);
        }
      }
    }
  }
  lista(b.aprendizaje, "aprendizaje");
  for (const l of lista(b.lineas, "lineas")) {
    exigir(esTexto(l.nombre), "una línea de combi no tiene nombre");
    exigir(esNumero(l.frecuencia) && l.frecuencia > 0, `la línea ${l.nombre} necesita su frecuencia en minutos`);
    for (const p of lista(l.puntos, `puntos de ${l.nombre}`)) {
      exigir(esNumero(p.lat) && esNumero(p.lon) && typeof p.paradero === "boolean", `la línea ${l.nombre} tiene un punto inválido`);
    }
  }
  return b as unknown as Bitacora;
};

/** Zonas y lugares: se cargan una sola vez. El id es la posición en la lista más 1. */
const cargarZonasYLugares = (bd: DatabaseSync, ctx: RedPreparada, zonas: readonly Zona[]): void => {
  const zona = bd.prepare("INSERT OR IGNORE INTO zona (id, nombre, lat_centro, lon_centro) VALUES (?, ?, ?, ?)");
  zonas.forEach((z, i) => zona.run(i + 1, z.nombre, z.lat, z.lon));
  const lugar = bd.prepare("INSERT OR IGNORE INTO lugar (id, nodo_id, tipo, nombre, min_transbordo) VALUES (?, ?, ?, ?, ?)");
  ctx.red.lugares.forEach((l, i) => {
    if (l.tipo === "paradero") return; // los paraderos están en linea_parada
    const minutos = l.tipo === "estacionamiento" ? MINUTOS_ESTACIONAR : 0;
    lugar.run(i + 1, ubicar(ctx, l.lat, l.lon), l.tipo, l.nombre || null, minutos);
  });
};

/** Guarda las líneas mapeadas con su recorrido. Devuelve el id de cada una. */
const guardarLineas = (bd: DatabaseSync, lineas: ReadonlyMap<string, Linea>): Map<string, number> => {
  const ids = new Map<string, number>();
  const linea = bd.prepare(
    `INSERT INTO linea (nombre, frecuencia_min) VALUES (?, ?)
     ON CONFLICT (nombre) DO UPDATE SET frecuencia_min = excluded.frecuencia_min RETURNING id`,
  );
  const parada = bd.prepare("INSERT INTO linea_parada (linea_id, orden, nodo_id, es_paradero) VALUES (?, ?, ?, ?)");
  for (const l of lineas.values()) {
    const { id } = linea.get(l.nombre, l.frecuencia) as { id: number };
    ids.set(l.nombre, id);
    bd.prepare("DELETE FROM linea_parada WHERE linea_id = ?").run(id);
    const paraderos = new Set(l.paraderos);
    l.recorrido.forEach((nodo, i) => parada.run(id, i + 1, nodo, paraderos.has(i) ? 1 : 0));
  }
  return ids;
};

const zonaMasCercana = (zonas: readonly Zona[], lat: number, lon: number): number => {
  let mejor = 0;
  let menor = Infinity;
  zonas.forEach((z, i) => {
    const d = distanciaMetros(lat, lon, z.lat, z.lon);
    if (d < menor) {
      menor = d;
      mejor = i;
    }
  });
  if (menor > LADO_ZONA_M * 2) throw new Error("La zona de origen está fuera del área de estudio.");
  return mejor;
};

/** Minutos del cálculo básico: camino más corto a velocidad fija, sin hora punta ni lluvia. */
export const minutosBasicos = (ctx: RedPreparada, origen: number, destino: number, modo: Modo): number | null => {
  const largo = Float64Array.from(ctx.red.tramos, (t) => t.largo);
  const grafo = modo === "pie" ? ctx.peatonal : ctx.vehicular;
  const kmh = modo === "pie" ? VELOCIDAD_PIE_KMH : VELOCIDAD_BASICA_KMH;
  const metros = dijkstra(grafo, [[origen, 0]], largo, { destino }).costo[destino]!;
  return metros === Infinity ? null : metros / kmhAMetrosPorMinuto(kmh);
};

export type EntornoCarga = {
  ctx: RedPreparada;
  zonas: readonly Zona[];
  lineas: ReadonlyMap<string, Linea>;
  /** Puntos de bajada por modo (los mismos que usa el servidor). */
  candidatosTaxi: readonly number[];
  candidatosAuto: readonly number[];
};
export type ResultadoCarga = { alias: string; guardados: number; omitidos: { viaje: string; motivo: string }[] };

const segundosDe = (h: string): number => {
  const [hh, mm, ss] = h.split(":").map(Number);
  return hh! * 3600 + mm! * 60 + (ss ?? 0);
};

/** Nodo de la red más cercano a un punto GPS, o null si está a más de LEJOS_DE_LA_RED_M de una calle. */
const nodoCercano = (ctx: RedPreparada, p: Punto, peatonal = false): number | null => {
  const nodo = peatonal ? ubicarPeatonal(ctx, p.lat, p.lon) : ubicar(ctx, p.lat, p.lon);
  const [lat, lon] = ctx.red.nodos[nodo]!;
  return distanciaMetros(p.lat, p.lon, lat, lon) <= LEJOS_DE_LA_RED_M ? nodo : null;
};

/** Reemplaza en la base todo lo del estudiante (alias) por lo que trae el archivo. */
export const cargarBitacora = (bd: DatabaseSync, e: EntornoCarga, b: Bitacora): ResultadoCarga =>
  enTransaccion(bd, () => {
    const { ctx } = e;
    cargarZonasYLugares(bd, ctx, e.zonas);
    const idLinea = guardarLineas(bd, e.lineas);
    const resultado: ResultadoCarga = { alias: b.alias, guardados: 0, omitidos: [] };

    if (!b.zona) {
      if (b.viajes.length > 0) throw new Error("Falta la zona de origen: elígela en el perfil de la app y exporta otra vez.");
      return resultado; // archivo solo con aprendizaje o líneas
    }
    bd.prepare(consultaSql("B1")).run({ alias: b.alias });
    const zona = zonaMasCercana(e.zonas, b.zona.lat, b.zona.lon);
    const z = e.zonas[zona]!;
    // La base exige la línea a quien usa combi. Si aún no está mapeada, el modo habitual queda como
    // «taxi»; cada viaje conserva su modo real.
    const lineaHabitual = b.linea ? idLinea.get(b.linea) : undefined;
    const modoHabitual = b.modo === "combi" && lineaHabitual === undefined ? "taxi" : b.modo;
    const { lastInsertRowid: estudiante } = bd
      .prepare("INSERT INTO estudiante (alias, zona_id, modo, perfil, linea_id) VALUES (?, ?, ?, ?, ?)")
      .run(b.alias, zona + 1, modoHabitual, b.perfil, lineaHabitual ?? null);

    const clases = new Map<string, { id: number; nodo: number }>();
    const buscarLugar = bd.prepare("SELECT id FROM lugar WHERE nombre = ? AND tipo = 'universidad' ORDER BY id");
    for (const c of b.clases) {
      const lugar = buscarLugar.get(c.destino) as { id: number } | undefined;
      if (!lugar) throw new Error(`La clase ${c.curso} va a un lugar que no está en la red: ${c.destino}`);
      const { lastInsertRowid } = bd
        .prepare("INSERT INTO clase (estudiante_id, destino_id, curso, dia, hora_entrada) VALUES (?, ?, ?, ?, ?)")
        .run(estudiante, lugar.id, c.curso, c.dia, c.hora);
      clases.set(c.id, { id: Number(lastInsertRowid), nodo: ubicarLugar(ctx, c.destino) });
    }

    const insertar = bd.prepare(
      `INSERT INTO viaje (clase_id, fecha, salida, llegada, modo, linea_id, lluvia, bajo_en, incidentes,
                          min_estimado, min_basico, min_real, nodo_bajada_estimado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertarTramo = bd.prepare(
      `INSERT INTO viaje_tramo (viaje_id, orden, tipo, vehiculo, inicio, fin, metros, nodo_subida, nodo_bajada, lugar)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const v of b.viajes) {
      const omitir = (motivo: string) => resultado.omitidos.push({ viaje: `${v.fecha} ${v.salida}`, motivo });
      const clase = clases.get(v.clase)!;
      // Con recorrido GPS, la estimación va del punto real de salida al punto real de llegada (la
      // puerta de la facultad, por ejemplo). Sin recorrido, de la zona de 250 m a la universidad.
      const primero = v.recorrido?.[0];
      const ultimo = v.recorrido?.at(-1);
      const origenGps = primero ? nodoCercano(ctx, { lat: primero[0], lon: primero[1] }, v.modo === "pie") : null;
      const destinoGps = ultimo ? nodoCercano(ctx, { lat: ultimo[0], lon: ultimo[1] }) : null;
      const origen = origenGps ?? (v.modo === "pie" ? z.nodoPeatonal : z.nodoVehiculo);
      const destino = destinoGps ?? clase.nodo;
      const linea = v.modo === "combi" ? e.lineas.get(v.linea!) : undefined;
      if (v.modo === "combi" && !linea) {
        omitir(`la línea «${v.linea}» todavía no está mapeada`);
        continue;
      }
      const salida = aMinutos(v.salida);
      const viaje = mejorViaje(ctx, {
        origen,
        destino,
        condiciones: {
          minuto: inicioDeFranja(salida),
          lluvia: v.lluvia,
          perfil: b.perfil,
          modo: v.modo,
          domingo: new Date(`${v.fecha}T12:00:00Z`).getUTCDay() === 0,
        },
        candidatos: v.modo === "auto" ? e.candidatosAuto : v.modo === "taxi" ? e.candidatosTaxi : undefined,
        linea,
      });
      const basico = minutosBasicos(ctx, origen, destino, v.modo);
      if (!viaje || !basico || viaje.minutos.total <= 0) {
        omitir("no hay ruta entre su zona y el destino");
        continue;
      }
      // Con tramos, los minutos reales salen de las horas con segundos del primer y último tramo.
      const tramos = v.tramos ?? [];
      const minReal =
        tramos.length > 0 ? (segundosDe(tramos.at(-1)!.fin) - segundosDe(tramos[0]!.inicio)) / 60 : aMinutos(v.llegada) - salida;
      const { lastInsertRowid: idViaje } = insertar.run(
        clase.id,
        v.fecha,
        v.salida,
        v.llegada,
        v.modo,
        linea ? idLinea.get(linea.nombre)! : null,
        v.lluvia,
        v.bajoEn?.trim() || null,
        v.incidentes?.trim() || null,
        viaje.minutos.total,
        basico,
        minReal,
        v.modo === "pie" ? null : viaje.bajada,
      );
      tramos.forEach((tr, i) => {
        const enVehiculo = tr.tipo === "vehiculo";
        insertarTramo.run(
          idViaje,
          i + 1,
          tr.tipo,
          tr.vehiculo ?? null,
          tr.inicio,
          tr.fin,
          tr.metros,
          enVehiculo ? nodoCercano(ctx, tr.desde) : null,
          enVehiculo ? nodoCercano(ctx, tr.hasta) : null,
          tr.lugar?.trim() || null,
        );
      });
      resultado.guardados++;
    }
    return resultado;
  });

/** Todos los viajes guardados, listos para validar(). */
export const leerViajes = (bd: DatabaseSync): ViajeReal[] =>
  bd
    .prepare(
      `SELECT e.alias AS estudiante, v.fecha, v.salida, v.llegada, c.hora_entrada AS entrada,
              v.min_real AS real, v.min_estimado AS estimado, v.min_basico AS basico
       FROM viaje v JOIN clase c ON c.id = v.clase_id JOIN estudiante e ON e.id = c.estudiante_id
       ORDER BY v.fecha, v.salida`,
    )
    .all()
    .map((fila) => ({ ...fila }) as ViajeReal);

/** Q1: razones real/estimado de un alias, de la más antigua a la más reciente. */
export const razonesDe = (bd: DatabaseSync, alias: string): number[] => {
  const fila = bd.prepare("SELECT id FROM estudiante WHERE alias = ?").get(alias) as { id: number } | undefined;
  if (!fila) return [];
  return bd.prepare(consultaSql("Q1")).all({ estudiante: fila.id }).map((r) => Number(r.razon));
};

export type TiempoPorTramo = { tipo: TipoTramo; vehiculo: string; tramos: number; minutos: number; metros: number };
/** Q8: minutos y metros promedio por tipo de tramo (viajes grabados con GPS). */
export const tiemposPorTramo = (bd: DatabaseSync): TiempoPorTramo[] =>
  bd.prepare(consultaSql("Q8")).all().map((f) => ({ ...f }) as TiempoPorTramo);

export type ComparacionBajada = { fecha: string; modo: string; lugar: string | null; metros: number };
/** Q9: distancia entre donde bajó realmente y donde recomendaba bajar Puntual. */
export const compararBajadas = (bd: DatabaseSync): ComparacionBajada[] =>
  bd
    .prepare(consultaSql("Q9"))
    .all()
    .map((f) => ({
      fecha: String(f.fecha),
      modo: String(f.modo),
      lugar: (f.lugar as string | null) ?? null,
      metros: distanciaMetros(Number(f.lat_real), Number(f.lon_real), Number(f.lat_estimado), Number(f.lon_estimado)),
    }));

export type EfectoLluvia = { lluvia: Lluvia; viajes: number; minutos: number };
/** Q3: minutos reales según la lluvia. */
export const efectoDeLluvia = (bd: DatabaseSync): EfectoLluvia[] =>
  bd.prepare(consultaSql("Q3")).all().map((f) => ({ ...f }) as EfectoLluvia);


/**
 * Pasa los puntos GPS de la app al formato de datos/lineas_combi.json. Deja un punto de paso cada
 * 250 m (y cada paradero): con puntos más juntos, el error del GPS haría dar vueltas a la ruta.
 */
export const aLineaDeArchivo = (ctx: RedPreparada, l: LineaBitacora) => {
  const puntosDePaso: { lat: number; lon: number }[] = [];
  const paraderos: { lat: number; lon: number }[] = [];
  for (const { lat, lon, paradero } of l.puntos) {
    const nodo = nodoMasCercano(ctx.red, lat, lon, (n) => esPuntoDeTransbordo(ctx, n));
    const [latNodo, lonNodo] = ctx.red.nodos[nodo]!;
    if (distanciaMetros(lat, lon, latNodo, lonNodo) > LEJOS_DE_LA_RED_M) continue;
    const anterior = puntosDePaso.at(-1);
    if (paradero) paraderos.push({ lat, lon });
    if (paradero || !anterior || distanciaMetros(lat, lon, anterior.lat, anterior.lon) >= LADO_ZONA_M) puntosDePaso.push({ lat, lon });
  }
  return { nombre: l.nombre, frecuencia: l.frecuencia, puntosDePaso, paraderos };
};
