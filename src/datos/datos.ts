// Acceso a la base de datos puntual.db (SQLite con node:sqlite, incluido en Node 22).
// Responsable: Maricielo Cerrón (datos), con Alessandro Villogas (resultados de Campus).
//
// Guarda la red vial y los resultados de Puntual Campus, y responde las consultas Q4 y Q5 de
// bd/consultas.sql. La bitácora de viajes (Q1 y Q3) está en bitacora.ts.
// Node 22 marca node:sqlite como experimental: npm start lo ejecuta con
// --disable-warning=ExperimentalWarning para que no ensucie la consola.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { saturacionDeTramo, exposicionEnCruces, type RedCampus, type ResultadoEscenario } from "../nucleo/campus.ts";
import { riesgoBase } from "../nucleo/costos.ts";
import { CAPACIDAD, CAPACIDAD_POR_DEFECTO, SIN_PAVIMENTAR } from "../nucleo/parametros.ts";

const CARPETA_BD = path.resolve(import.meta.dirname, "..", "..", "bd");
export const RUTA_BD = path.resolve(import.meta.dirname, "..", "..", "datos", "puntual.db");

/** Abre (o crea) la base y aplica el esquema; ":memory:" sirve para las pruebas. */
export const abrirBase = (ruta: string = RUTA_BD): DatabaseSync => {
  const bd = new DatabaseSync(ruta);
  bd.exec(fs.readFileSync(path.join(CARPETA_BD, "esquema.sql"), "utf8"));
  // Bases creadas antes de la bitácora con GPS: se les agrega la columna nueva de viaje.
  const columnas = bd.prepare("PRAGMA table_info(viaje)").all().map((c) => c.name);
  if (!columnas.includes("nodo_bajada_estimado")) bd.exec("ALTER TABLE viaje ADD COLUMN nodo_bajada_estimado INTEGER REFERENCES nodo(id)");
  return bd;
};

/** Ejecuta `trabajo` dentro de una transacción: o se guarda todo, o nada. */
export const enTransaccion = <T>(bd: DatabaseSync, trabajo: () => T): T => {
  bd.exec("BEGIN");
  try {
    const resultado = trabajo();
    bd.exec("COMMIT");
    return resultado;
  } catch (error) {
    bd.exec("ROLLBACK");
    throw error;
  }
};

const contar = (bd: DatabaseSync, tabla: "nodo" | "tramo"): number =>
  Number((bd.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n);

/** Minuto del día → 'HH:MM'. */
export const aHora = (minuto: number): string =>
  `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;

/**
 * Copia los nodos y tramos de la red a la base, una sola vez. Si la base ya tiene otra red
 * (otro red.json), se detiene en lugar de mezclarlas.
 */
export const cargarRed = (bd: DatabaseSync, rc: RedCampus): void => {
  const { red, avenida } = rc.ctx;
  const nodos = contar(bd, "nodo");
  const tramos = contar(bd, "tramo");
  if (nodos === red.nodos.length && tramos === red.tramos.length) return;
  if (nodos > 0 || tramos > 0) {
    throw new Error("La base tiene otra red vial. Borra datos/puntual.db para crearla de nuevo con la red actual.");
  }
  enTransaccion(bd, () => {
    const nodo = bd.prepare("INSERT INTO nodo (id, lat, lon, es_avenida) VALUES (?, ?, ?, ?)");
    red.nodos.forEach(([lat, lon], id) => nodo.run(id, lat, lon, avenida[id] ? 1 : 0));
    const tramo = bd.prepare(
      `INSERT INTO tramo (id, origen_id, destino_id, largo_m, tipo_via, sentido, nombre, capacidad, riesgo,
                          apto_veh, apto_pie, escaleras, superficie)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const t of red.tramos) {
      tramo.run(
        t.id,
        t.u,
        t.v,
        Math.max(t.largo, 0.01),
        t.tipo,
        t.sentido,
        t.nombre || null,
        CAPACIDAD[t.tipo] ?? CAPACIDAD_POR_DEFECTO,
        riesgoBase(t, 7 * 60, avenida), // riesgo a las 7:00, la hora de entrada que se estudia
        t.veh ? 1 : 0,
        t.pie ? 1 : 0,
        t.escaleras ? 1 : 0,
        SIN_PAVIMENTAR.has(t.superficie) ? "sin_pavimentar" : "pavimentada",
      );
    }
  });
};

/**
 * Guarda un escenario simulado con sus franjas y resultados (si ya existía, lo reemplaza).
 * Por tramo se juntan sus dos sentidos: volumen = suma, minutos = promedio pesado por volumen y
 * saturación = la del sentido más cargado. Así, Σ volumen·(minutos − minutos_libre) de Q5 es
 * exactamente Σ x·(t − t0) sobre los arcos, la cantidad que calcula campus.ts.
 * @returns el id del escenario en la base
 */
export const guardarEscenario = (bd: DatabaseSync, rc: RedCampus, r: ResultadoEscenario, estudiantes: number): number =>
  enTransaccion(bd, () => {
    bd.prepare("DELETE FROM escenario WHERE nombre = ?").run(r.escenario.nombre);
    const { lastInsertRowid } = bd
      .prepare("INSERT INTO escenario (nombre, n_estudiantes, descripcion) VALUES (?, ?, ?)")
      .run(r.escenario.nombre, estudiantes, r.escenario.descripcion);
    const id = Number(lastInsertRowid);
    const franja = bd.prepare("INSERT INTO escenario_franja (escenario_id, franja, fraccion) VALUES (?, ?, ?)");
    const tramo = bd.prepare(
      "INSERT INTO resultado_tramo (escenario_id, franja, tramo_id, volumen, saturacion, minutos, minutos_libre) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    const cruce = bd.prepare(
      "INSERT INTO resultado_cruce (escenario_id, franja, nodo_id, peatones, vehiculos, exposicion) VALUES (?, ?, ?, ?, ?, ?)",
    );
    r.franjas.forEach((f, i) => {
      const hora = aHora(f.entrada);
      franja.run(id, hora, r.escenario.franjas[i]!.fraccion);
      rc.arcosDeTramo.forEach((arcos, t) => {
        if (arcos.length === 0) return; // tramo peatonal
        const libre = rc.t0[arcos[0]!]!;
        let volumen = 0;
        let perdidos = 0;
        for (const a of arcos) {
          volumen += f.volumen[a]!;
          perdidos += f.volumen[a]! * (f.tiempo[a]! - rc.t0[a]!);
        }
        const minutos = volumen > 0 ? libre + perdidos / volumen : libre;
        tramo.run(id, hora, t, volumen, saturacionDeTramo(rc, f, t), minutos, libre);
      });
      for (const c of exposicionEnCruces(rc, f)) cruce.run(id, hora, c.nodo, c.peatones, c.vehiculos, c.exposicion);
    });
    return id;
  });

/** Texto de una consulta de bd/consultas.sql por su etiqueta ("Q4", "Q5"...), sin comentarios. */
export const consultaSql = (etiqueta: string): string => {
  const texto = fs.readFileSync(path.join(CARPETA_BD, "consultas.sql"), "utf8");
  const inicio = texto.indexOf(`-- ${etiqueta}.`);
  if (inicio === -1) throw new Error(`No está la consulta ${etiqueta} en consultas.sql`);
  const fin = texto.indexOf(";", inicio);
  return texto
    .slice(inicio, fin + 1)
    .split("\n")
    .filter((linea) => !linea.trimStart().startsWith("--"))
    .join("\n");
};

export type TramoSaturado = { id: number; nombre: string | null; tipo_via: string; volumen: number; saturacion: number };
export type ComparacionEscenario = { nombre: string; minutos_perdidos: number; exposicion: number };

/** Q4: los diez tramos más saturados de un escenario en una franja ('HH:MM'). */
export const tramosMasSaturados = (bd: DatabaseSync, escenario: number, franja: string): TramoSaturado[] =>
  bd.prepare(consultaSql("Q4")).all({ escenario, franja }).map((fila) => ({ ...fila }) as TramoSaturado);

/** Q5: minutos-vehículo perdidos y exposición total de cada escenario guardado. */
export const compararEscenarios = (bd: DatabaseSync): ComparacionEscenario[] =>
  bd.prepare(consultaSql("Q5")).all().map((fila) => ({ ...fila }) as ComparacionEscenario);
