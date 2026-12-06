// Verifica esquema.sql y consultas.sql en SQLite con node:sqlite (incluido en Node 22).
// Usa una base en memoria con datos de ejemplo mínimos: NO son resultados reales.
// Los valores esperados se calcularon a mano antes de ejecutar.
// Ejecutar desde la carpeta bd:   node --disable-warning=ExperimentalWarning probar_sql.ts
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

type Parametros = Record<string, string | number>;
type Fila = Record<string, unknown>;

const CARPETA = import.meta.dirname;
const leer = (nombre: string): string => fs.readFileSync(path.join(CARPETA, nombre), "utf8");

let fallas = 0;
const verificar = (descripcion: string, obtenido: unknown, esperado: unknown): void => {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${descripcion}: ${JSON.stringify(obtenido)}`);
};

// Parámetros de ejemplo para las consultas que los usan.
const parametrosDe = (sql: string): Parametros => {
  const p: Parametros = {};
  if (sql.includes(":escenario")) p.escenario = 1;
  if (sql.includes(":franja")) p.franja = "07:00";
  if (sql.includes(":hora")) p.hora = "07:00";
  if (sql.includes(":linea")) p.linea = 1;
  if (sql.includes(":estudiante")) p.estudiante = 1;
  if (sql.includes(":desde")) p.desde = "2026-11-20";
  if (sql.includes(":colchon")) {
    p.q = 1.15;
    p.colchon = 5;
  }
  if (sql.includes(":fecha")) p.fecha = "2026-11-20";
  return p;
};

const consultar = (bd: DatabaseSync, sql: string, parametros: Parametros = {}): Fila[] =>
  bd.prepare(sql).all(parametros).map((fila) => ({ ...fila }));

const probarRechazo = (bd: DatabaseSync, descripcion: string, sql: string): void => {
  try {
    bd.exec(sql);
    fallas++;
    console.log(`FALLA ${descripcion}: se aceptó una fila inválida`);
  } catch (error) {
    console.log(`ok    ${descripcion} -> ${(error as Error).message}`);
  }
};

const cargarEjemplo = (bd: DatabaseSync): void => {
  bd.exec(`
    INSERT INTO nodo VALUES (1, -12.0423, -75.1903, 1), (2, -12.05, -75.20, 0), (3, -12.06, -75.21, 1);
    INSERT INTO tramo VALUES (1, 1, 2, 120.5, 'primary', 'ambos', 'Av. A', 700, 1, 1, 1, 0, 'pavimentada'),
                             (2, 2, 3, 80.0, 'residential', 'ida', 'Jr. B', 100, 0, 1, 1, 0, 'pavimentada');
    INSERT INTO lugar VALUES (1, 1, 'universidad', 'UPLA', 0);
    INSERT INTO zona VALUES (1, 'Z-07', -12.06, -75.21);
    INSERT INTO linea VALUES (1, 'Linea de ejemplo', NULL, 6);
    INSERT INTO linea_parada VALUES (1, 1, 3, 1), (1, 2, 2, 0), (1, 3, 1, 1);
    INSERT INTO estudiante VALUES (1, 'est-1', 1, 'combi', 'segura', 1);
    INSERT INTO clase VALUES (1, 1, 1, 'Algoritmos', 0, '07:00');
    INSERT INTO viaje (clase_id, fecha, salida, llegada, modo, linea_id, lluvia, min_estimado, min_basico, min_real)
      VALUES (1, '2026-11-20', '06:20', '06:53', 'combi', 1, 'sin', 30, 24, 33),
             (1, '2026-11-21', '06:15', '07:02', 'combi', 1, 'ligera', 40, 24, 47);
    INSERT INTO viaje_tramo VALUES (1, 1, 'pie', NULL, '06:20:00', '06:27:00', 520, NULL, NULL, NULL),
                                   (1, 2, 'espera', NULL, '06:27:00', '06:30:00', 4, NULL, NULL, NULL),
                                   (1, 3, 'vehiculo', 'combi', '06:30:00', '06:47:00', 5200, 3, 1, 'Urano'),
                                   (1, 4, 'pie', NULL, '06:47:00', '06:53:00', 380, NULL, NULL, NULL);
    UPDATE viaje SET nodo_bajada_estimado = 2 WHERE id = 1;
    INSERT INTO evento_vial VALUES (1, 2, 'cierre', '2026-11-20', '06:00', '09:00');
    INSERT INTO escenario VALUES (1, 'unico', 500, 'todos a las 7:00'), (2, 'escalonado', 500, '7:00, 7:15 y 7:30');
    INSERT INTO escenario_franja VALUES (1, '07:00', 1.0), (1, '07:15', 0), (1, '07:30', 0),
                                        (2, '07:00', 0.34), (2, '07:15', 0.33), (2, '07:30', 0.33);
    INSERT INTO resultado_tramo VALUES (1, '07:00', 1, 900, 1.29, 2.1, 1.0), (1, '07:00', 2, 60, 0.6, 1.1, 1.0),
                                       (2, '07:00', 1, 700, 1.0, 1.7, 1.0), (2, '07:15', 1, 650, 0.93, 1.5, 1.0);
    INSERT INTO resultado_cruce VALUES (1, '07:00', 1, 120, 300, 36000), (2, '07:00', 1, 40, 230, 9200),
                                       (2, '07:15', 1, 40, 210, 8400);
  `);
};

const bd = new DatabaseSync(":memory:");
bd.exec(leer("esquema.sql"));
cargarEjemplo(bd);

console.log("Consultas de consultas.sql:");
const consultas = leer("consultas.sql")
  .split(";")
  .filter((bloque) => bloque.includes("SELECT"));
const resultados = consultas.map((sql) => consultar(bd, sql, parametrosDe(sql)));
resultados.forEach((filas, i) => console.log(`Q${i + 1}: ${JSON.stringify(filas)}`));

console.log("Valores calculados a mano:");
const [q1 = [], q2 = [], , , q5 = [], , , q8 = [], q9 = []] = resultados;
const puntualidad = q2[0] ?? {};
verificar("Q1 razones 33/30 y 47/40", q1.map((f) => f.razon), [1.1, 1.175]);
verificar("Q2 puntual, básico y habitual (%)", [puntualidad.pct_puntual, puntualidad.pct_basico, puntualidad.pct_habitual], [100, 0, 50]);
verificar("Q5 minutos-vehículo perdidos", q5.map((f) => [f.nombre, f.minutos_perdidos]), [["escalonado", 815], ["unico", 996]]);
verificar("Q8 minutos y metros por tipo de tramo", q8.map((f) => [f.tipo, f.minutos, f.metros]), [["espera", 3, 4], ["pie", 6.5, 450], ["vehiculo", 17, 5200]]);
verificar("Q9 bajada real (nodo 1) y estimada (nodo 2)", q9.map((f) => [f.lugar, f.lat_real, f.lat_estimado]), [["Urano", -12.0423, -12.05]]);

console.log("Restricciones:");
probarRechazo(bd, "clave foránea inexistente", "INSERT INTO clase VALUES (2, 99, 1, 'X', 0, '07:00')");
probarRechazo(bd, "hora mal escrita", "INSERT INTO clase VALUES (3, 1, 1, 'X', 0, '7am')");
probarRechazo(bd, "llegada antes de salida", "INSERT INTO viaje (clase_id, fecha, salida, llegada, modo, lluvia, min_estimado, min_basico, min_real) VALUES (1, '2026-11-22', '07:00', '06:00', 'pie', 'sin', 10, 10, 10)");
probarRechazo(bd, "hora 29:59", "INSERT INTO clase VALUES (4, 1, 1, 'X', 0, '29:59')");
probarRechazo(bd, "viaje en combi sin línea", "INSERT INTO viaje (clase_id, fecha, salida, llegada, modo, lluvia, min_estimado, min_basico, min_real) VALUES (1, '2026-11-22', '06:00', '06:40', 'combi', 'sin', 30, 30, 40)");
probarRechazo(bd, "cierre con fecha mal escrita", "INSERT INTO evento_vial VALUES (2, 2, 'cierre', '20/11/2026', '06:00', '09:00')");
probarRechazo(bd, "fracciones que suman más de 1", "INSERT INTO escenario_franja VALUES (2, '07:45', 0.5)");
probarRechazo(bd, "paradero en la tabla lugar", "INSERT INTO lugar VALUES (2, 2, 'paradero', 'X', 0)");
probarRechazo(bd, "combi sin línea", "INSERT INTO estudiante VALUES (2, 'est-2', 1, 'combi', 'segura', NULL)");
probarRechazo(bd, "perfil desconocido", "INSERT INTO estudiante VALUES (3, 'est-3', 1, 'pie', 'turbo', NULL)");
probarRechazo(bd, "franja de escenario inexistente", "INSERT INTO resultado_tramo VALUES (1, '08:00', 1, 1, 1, 1, 1)");
probarRechazo(bd, "tramo en vehículo sin tipo de vehículo", "INSERT INTO viaje_tramo VALUES (2, 1, 'vehiculo', NULL, '06:20:00', '06:40:00', 4000, 3, 1, NULL)");

console.log("Borrado (B1):");
const conteo =
  "SELECT (SELECT COUNT(*) FROM clase) AS clases, (SELECT COUNT(*) FROM viaje) AS viajes, (SELECT COUNT(*) FROM viaje_tramo) AS tramos";
verificar("antes", consultar(bd, conteo), [{ clases: 1, viajes: 2, tramos: 4 }]);
bd.prepare("DELETE FROM estudiante WHERE alias = :alias").run({ alias: "est-1" });
verificar("después (en cascada)", consultar(bd, conteo), [{ clases: 0, viajes: 0, tramos: 0 }]);
bd.close();

console.log(fallas === 0 ? "\nTodas las verificaciones pasaron." : `\n${fallas} verificación(es) fallaron.`);
process.exitCode = fallas === 0 ? 0 : 1;
