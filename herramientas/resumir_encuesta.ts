// Resume las respuestas de la encuesta (totales y porcentajes) para el informe y las láminas.
//   1. En la hoja de respuestas de Google Forms: Archivo → Descargar → Valores separados por comas (.csv).
//   2. Guarda el archivo como datos/encuesta/respuestas.csv (formulario v1) o respuestas_v2.csv (formulario
//      nuevo). Esa carpeta no se sube al repositorio.
//   3. npm run encuesta                 (o: npm run encuesta -- otra/ruta.csv)
//   4. npm run presentacion             para que la lámina de la encuesta muestre los totales.
import fs from "node:fs";
import path from "node:path";
import { MINIMO_PARA_MOSTRAR, resumirEncuesta } from "../src/datos/encuesta.ts";

const RAIZ = path.resolve(import.meta.dirname, "..");
// Sin ruta: el CSV del formulario nuevo (respuestas_v2.csv) si existe; si no, el del primero (respuestas.csv).
const carpeta = path.join(RAIZ, "datos", "encuesta");
const archivo =
  process.argv[2] ??
  [path.join(carpeta, "respuestas_v2.csv"), path.join(carpeta, "respuestas.csv")].find((r) => fs.existsSync(r)) ??
  path.join(carpeta, "respuestas.csv");
if (!fs.existsSync(archivo)) {
  console.log(`No existe ${path.relative(RAIZ, archivo)}. Descarga la hoja de respuestas como CSV y guárdala ahí.`);
  process.exit(0);
}

const r = resumirEncuesta(fs.readFileSync(archivo, "utf8"));
const n = (x: number | null, d = 0): string => (x === null ? "—" : x.toLocaleString("es-PE", { maximumFractionDigits: d }));

console.log(
  `Formulario versión ${r.version} · respuestas: ${r.respuestas} · válidas: ${r.validas}` +
    (r.version === 2 ? ` · fuera de alcance (menores o sin clases presenciales): ${r.fueraDeAlcance}` : ""),
);
if (!r.suficiente) {
  console.log(`Con menos de ${MINIMO_PARA_MOSTRAR} respuestas válidas no se calculan porcentajes.`);
  process.exit(0);
}
console.log(`\nMedio principal (pregunta ${r.version === 1 ? 5 : 13})`);
for (const m of r.modos) console.log(`  ${m.modo.padEnd(32)} ${String(m.n).padStart(4)}  ${String(m.pct).padStart(3)} %`);
console.log(
  "  Para Puntual Campus (colectivo y mototaxi con taxi, moto con auto, sin «Otro»): " +
    Object.entries(r.modosCampus).map(([k, v]) => `${k} ${n(v * 100)} %`).join(" · "),
);
console.log(`\nHora de entrada (pregunta ${r.version === 1 ? 4 : 10}): ` + r.entradas.slice(0, 5).map((e) => `${e.hora} ${e.pct} %`).join(" · "));
console.log(`Salida mediana: ${r.salidaMediana ?? "—"} · viaje: mediana ${n(r.minutosMediana, 1)} min, percentil 80 ${n(r.minutosP80, 1)} min`);
console.log(`Llegó tarde al menos una vez en dos semanas: ${n(r.tardePct)} %`);
console.log(`Baja antes de la puerta (quienes van en vehículo): ${n(r.bajanAntesPct)} %`);
console.log(`Usaría una recomendación de hora de salida: ${n(r.usariaPct)} %`);
if (r.escalonado) console.log(`Cambiaría 15 min su hora de entrada: sí ${r.escalonado.si} % · depende ${r.escalonado.depende} % · no ${r.escalonado.no} %`);
console.log("Distritos: " + r.distritos.slice(0, 6).map((d) => `${d.distrito} ${d.n}`).join(" · "));
if (r.diasMediana !== null) console.log(`Días por semana (mediana): ${n(r.diasMediana, 1)}`);
if (r.efectoEscalonado) {
  const e = r.efectoEscalonado;
  console.log(`Si se moviera 15 min la entrada: beneficia ${e.beneficia} % · no afecta ${e.noAfecta} % · perjudica ${e.perjudica} % · no sabe ${e.noSabe} %`);
}
if (r.causasTardanza.length) console.log("Causa de la tardanza: " + r.causasTardanza.map((c) => `${c.causa} ${c.pct} %`).join(" · "));
if (r.riesgoCrucePct !== null) console.log(`Siente riesgo de atropello con frecuencia (4 o 5): ${r.riesgoCrucePct} %`);
if (r.internetSiemprePct !== null) console.log(`Tiene internet móvil siempre en el viaje: ${r.internetSiemprePct} %`);
if (r.variosVehiculosPct !== null) console.log(`Toma 2 o más vehículos (combi, bus o colectivo): ${r.variosVehiculosPct} %`);
