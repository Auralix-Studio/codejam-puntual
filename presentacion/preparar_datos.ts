// Genera presentacion/datos.js: la red real, un viaje de ejemplo y los resultados de Campus, tal como
// los calcula Puntual. Así las láminas nunca muestran un número escrito a mano que el modelo no dé.
// Ejecutar desde la raíz:   npm run presentacion
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { RespuestaCampus, RespuestaPlan } from "../src/compartido/api.ts";
import { resumirEncuesta, type ResumenEncuesta } from "../src/datos/encuesta.ts";
import { prepararRed } from "../src/nucleo/contexto.ts";
import { VIAS_PRINCIPALES } from "../src/nucleo/parametros.ts";
import { leerRed } from "../src/nucleo/red.ts";
import { crearCampus } from "../src/servidor/campus.ts";
import { crearServicio, responderPlan } from "../src/servidor/planificador.ts";

const RAIZ = path.resolve(import.meta.dirname, "..");
const ctx = prepararRed(leerRed(path.join(RAIZ, "datos", "red.json")));
const servicio = crearServicio(ctx, new Map());
const { red } = ctx;

// Proyección local en metros (la misma idea que la página): x hacia el este, y hacia el sur.
const { latMax, lonMin, latMin, lonMax } = servicio.limites;
const metrosLon = 111_320 * Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
const METROS_LAT = 110_574;
const px = (lon: number): number => Math.round((lon - lonMin) * metrosLon);
const py = (lat: number): number => Math.round((latMax - lat) * METROS_LAT);
const punto = (c: { lat: number; lon: number }) => ({ x: px(c.lon), y: py(c.lat) });

/** Trazo SVG de varios tramos, en metros enteros. */
const trazo = (ids: Iterable<number>): string => {
  let d = "";
  for (const id of ids) {
    const g = red.tramos[id]?.geom;
    if (!g || g.length < 2) continue;
    d += `M${px(g[0]![1])} ${py(g[0]![0])}`;
    for (let i = 1; i < g.length; i++) d += `L${px(g[i]![1])} ${py(g[i]![0])}`;
  }
  return d;
};

/** Ruta como una sola línea continua, en el orden del viaje, para que se dibuje de principio a fin. */
const trazoRuta = (tramos: readonly number[]): string => {
  const puntos: string[] = [];
  let siguiente = -1;
  tramos.forEach((id, i) => {
    const t = red.tramos[id]!;
    if (i === 0) {
      const otro = tramos[1] === undefined ? undefined : red.tramos[tramos[1]]!;
      siguiente = otro && (t.u === otro.u || t.u === otro.v) ? t.v : t.u;
    }
    const alDerecho = t.u === siguiente;
    const g = alDerecho ? t.geom : [...t.geom].reverse();
    for (const [lat, lon] of g) puntos.push(`${px(lon!)} ${py(lat!)}`);
    siguiente = alDerecho ? t.v : t.u;
  });
  return puntos.length ? `M${puntos.join("L")}` : "";
};

/** Pruebas que pasan hoy, contadas por Vitest. */
const contarPruebas = (): number => {
  const archivo = path.join(os.tmpdir(), "puntual-pruebas.json");
  execSync(`npx vitest run --reporter=json --outputFile="${archivo}"`, { cwd: RAIZ, stdio: "ignore" });
  const r = JSON.parse(fs.readFileSync(archivo, "utf8"));
  if (!r.success) throw new Error("Hay pruebas que fallan: corregirlas antes de generar las láminas.");
  return r.numPassedTests;
};

const clase = (id: number): "principal" | "local" | "peatonal" => {
  const t = red.tramos[id]!;
  return VIAS_PRINCIPALES.has(t.tipo) ? "principal" : t.veh ? "local" : "peatonal";
};
const ids = red.tramos.map((t) => t.id);

const CENTRO = { lat: -12.0686, lon: -75.2103 };
const UPLA = "Universidad Peruana Los Andes";
const plan = (lluvia: "sin" | "intensa"): Extract<RespuestaPlan, { ok: true }> => {
  const r = responderPlan(servicio, { origen: CENTRO, destino: UPLA, entrada: "07:00", modo: "taxi", perfil: "equilibrada", lluvia });
  if (!r.ok) throw new Error(r.mensaje);
  return r;
};
const seco = plan("sin");
const lluvia = plan("intensa");
const v = seco.recomendada;

const campus = crearCampus(servicio, ":memory:")();
if (!campus.ok) throw new Error(campus.mensaje);

/** Saturación de una franja en tres trazos, por nivel (los mismos cortes que la página). */
const niveles = (pares: [number, number][]) => ({
  media: trazo(pares.filter(([, s]) => s > 0 && s <= 1).map(([t]) => t)),
  alta: trazo(pares.filter(([, s]) => s > 1 && s <= 1.5).map(([t]) => t)),
  critica: trazo(pares.filter(([, s]) => s > 1.5).map(([t]) => t)),
});
const escenario = (nombre: string) => campus.escenarios.find((e) => e.nombre === nombre)!;
const unico = escenario("unico");
const escalonado = escenario("escalonado");
const maxSat = (e: typeof unico): number => Math.max(...e.franjas.flatMap((f) => f.saturados.map((t) => t.saturacion)));
const upla = red.lugares.find((l) => l.tipo === "universidad" && l.nombre === UPLA)!;

const datos = {
  generado: new Date().toISOString().slice(0, 10),
  ancho: px(lonMax),
  alto: py(latMin),
  red: {
    principal: trazo(ids.filter((i) => clase(i) === "principal")),
    local: trazo(ids.filter((i) => clase(i) === "local")),
    peatonal: trazo(ids.filter((i) => clase(i) === "peatonal")),
  },
  cuentas: { nodos: red.nodos.length, tramos: red.tramos.length, lugares: red.lugares.length },
  upla: punto(upla),
  viaje: {
    origen: punto(seco.origenUbicado),
    destino: punto(seco.destinoUbicado),
    bajada: punto(v.bajada),
    directo: v.directo,
    vehiculo: trazoRuta(v.tramosVehiculo),
    pie: trazo([...v.tramosPieInicio, ...v.tramosPieFinal]),
    salida: v.salida,
    llegada: v.llegadaEstimada,
    minutos: v.minutos,
    calles: v.calles,
    margen: seco.margen,
    salidaLluvia: lluvia.recomendada.salida,
    aviso: lluvia.aviso,
    perfiles: seco.perfiles,
  },
  pruebas: contarPruebas(),
  // Medido en la laptop del equipo con npm run medir (los mismos valores del informe).
  medidas: { preparar: 35, planes: 41, memoria: 79 },
  campus: {
    reduccionMinutos: Math.round((1 - escalonado.minutosPerdidos / unico.minutosPerdidos) * 100),
    reduccionExposicion: Math.round((1 - escalonado.exposicion / unico.exposicion) * 100),
    poblacion: campus.poblacion,
    unico: { minutos: unico.minutosPerdidos, exposicion: unico.exposicion, exposicionM: unico.exposicion / 1e6, saturacionMaxima: maxSat(unico), mapa: niveles(unico.franjas[0]!.mapa) },
    escalonado: {
      minutos: escalonado.minutosPerdidos,
      exposicion: escalonado.exposicion,
      exposicionM: escalonado.exposicion / 1e6,
      saturacionMaxima: maxSat(escalonado),
      mapa: niveles(escalonado.franjas[0]!.mapa),
    },
    saturados: unico.franjas[0]!.saturados.slice(0, 3).map((t) => ({ nombre: t.nombre, saturacion: t.saturacion })),
    criticos: campus.criticos.slice(0, 5).map((c) => ({
      nombre: c.nombre,
      usuarios: c.usuarios,
      minutosTotales: c.minutosTotales,
      aumento: c.aumentoPorAfectado,
      trazo: trazo([c.tramo]),
      centro: punto({ lat: red.nodos[red.tramos[c.tramo]!.u]![0], lon: red.nodos[red.tramos[c.tramo]!.u]![1] }),
    })),
    milisegundos: campus.milisegundos,
  },
};

// Encuesta: solo totales y porcentajes (nunca respuestas individuales). Sin el CSV, la lámina dice «en curso».
// PUNTUAL_ENCUESTA permite probar la lámina con un CSV inventado sin tocar el real.
// Si ya está el CSV del formulario nuevo (v2), se usa ese; si no, el del primero (v1).
const carpetaEncuesta = path.join(RAIZ, "datos", "encuesta");
const rutaEncuesta =
  process.env.PUNTUAL_ENCUESTA ??
  [path.join(carpetaEncuesta, "respuestas_v2.csv"), path.join(carpetaEncuesta, "respuestas.csv")].find((r) => fs.existsSync(r)) ??
  path.join(carpetaEncuesta, "respuestas.csv");
const resumen: ResumenEncuesta | null = fs.existsSync(rutaEncuesta) ? resumirEncuesta(fs.readFileSync(rutaEncuesta, "utf8")) : null;
const encuesta = !resumen
  ? { hay: false, suficiente: false, validas: 0 }
  : !resumen.suficiente
    ? { hay: true, suficiente: false, validas: resumen.validas }
    : { hay: true, ...resumen, distritos: resumen.distritos.slice(0, 4), entradas: resumen.entradas.slice(0, 3) };

const salida = path.join(import.meta.dirname, "datos.js");
fs.writeFileSync(
  salida,
  "// Generado por presentacion/preparar_datos.ts con la red real y el modelo de Puntual. No editar a mano.\n" +
    `window.PUNTUAL = ${JSON.stringify({ ...datos, encuesta })};\n`,
);
console.log(`datos.js: ${(fs.statSync(salida).size / 1024).toFixed(0)} KB`);
console.log("viaje", v.salida, v.llegadaEstimada, v.directo ? "directo" : "con bajada", v.minutos, "lluvia", lluvia.recomendada.salida);
console.log("H1", unico.minutosPerdidos, escalonado.minutosPerdidos, unico.exposicion, escalonado.exposicion, maxSat(unico), maxSat(escalonado));
console.log("criticos", datos.campus.criticos.map((c) => `${c.nombre} ${c.minutosTotales}`).join("; "));
