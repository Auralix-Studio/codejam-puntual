// Carga los archivos de la app de bitácora y muestra la validación.
//   npm run bitacora                        carga todos los .json de datos/bitacora
//   npm run bitacora -- ruta/archivo.json   carga solo ese archivo
import fs from "node:fs";
import path from "node:path";
import {
  aLineaDeArchivo,
  cargarBitacora,
  compararBajadas,
  efectoDeLluvia,
  leerViajes,
  razonesDe,
  tiemposPorTramo,
  validarBitacora,
  type Bitacora,
} from "../src/datos/bitacora.ts";
import { abrirBase, cargarRed } from "../src/datos/datos.ts";
import { prepararCampus } from "../src/nucleo/campus.ts";
import { prepararRed, puntosDeBajada } from "../src/nucleo/contexto.ts";
import { zonasDelSector } from "../src/nucleo/poblacion.ts";
import { margenDePuntualidad } from "../src/nucleo/prediccion.ts";
import { leerRed } from "../src/nucleo/red.ts";
import { validar, type Metricas } from "../src/nucleo/validacion.ts";
import { cargarLineas, trazarLinea, type LineaEnArchivo } from "../src/servidor/lineas.ts";

const RAIZ = path.resolve(import.meta.dirname, "..");
const CARPETA = path.join(RAIZ, "datos", "bitacora");
const RUTA_LINEAS = path.join(RAIZ, "datos", "lineas_combi.json");

const fallo = (texto: string): void => {
  console.error(texto);
  process.exitCode = 1;
};

const enCarpeta = (): string[] =>
  fs.existsSync(CARPETA) ? fs.readdirSync(CARPETA).filter((a) => a.endsWith(".json")).map((a) => path.join(CARPETA, a)) : [];
const archivos = process.argv.length > 2 ? process.argv.slice(2) : enCarpeta();
if (archivos.length === 0) {
  console.log("No hay archivos. Copia en datos/bitacora/ los .json que exporta la app y vuelve a ejecutar.");
  process.exit(0);
}

const bitacoras: Bitacora[] = [];
for (const archivo of archivos) {
  try {
    bitacoras.push(validarBitacora(JSON.parse(fs.readFileSync(archivo, "utf8"))));
  } catch (error) {
    fallo(`${path.basename(archivo)}: ${(error as Error).message}`);
  }
}

const ctx = prepararRed(leerRed(path.join(RAIZ, "datos", "red.json")));

// 1. Líneas de combi nuevas: se prueban antes de guardarlas en lineas_combi.json.
const lineas: LineaEnArchivo[] = fs.existsSync(RUTA_LINEAS) ? JSON.parse(fs.readFileSync(RUTA_LINEAS, "utf8")) : [];
for (const mapeada of bitacoras.flatMap((b) => b.lineas)) {
  try {
    const nueva = aLineaDeArchivo(ctx, mapeada);
    const { recorrido, paraderos } = trazarLinea(ctx, nueva);
    const i = lineas.findIndex((l) => l.nombre === nueva.nombre);
    if (i === -1) lineas.push(nueva);
    else lineas[i] = nueva;
    console.log(`Línea ${nueva.nombre}: ${paraderos.length} paraderos, ${recorrido.length} nodos. Revísala en el mapa.`);
  } catch (error) {
    fallo(`Línea ${mapeada.nombre} no se guardó: ${(error as Error).message}`);
  }
}
if (lineas.length > 0) fs.writeFileSync(RUTA_LINEAS, JSON.stringify(lineas, null, 2) + "\n");

// 2. Viajes.
const bd = abrirBase();
cargarRed(bd, prepararCampus(ctx));
const entorno = {
  ctx,
  zonas: zonasDelSector(ctx),
  lineas: cargarLineas(ctx, RUTA_LINEAS),
  candidatosTaxi: puntosDeBajada(ctx, ["paradero", "estacionamiento"]),
  candidatosAuto: puntosDeBajada(ctx, ["estacionamiento"]),
};
for (const b of bitacoras) {
  try {
    const r = cargarBitacora(bd, entorno, b);
    console.log(`${r.alias}: ${r.guardados} viajes guardados`);
    for (const o of r.omitidos) console.log(`   omitido ${o.viaje}: ${o.motivo}`);
    if (r.guardados > 0) console.log(`   margen q = ${margenDePuntualidad(razonesDe(bd, r.alias)).toFixed(2)} (1.15 con menos de 10 viajes)`);
  } catch (error) {
    fallo(`${b.alias}: ${(error as Error).message}`);
  }
}

// 3. Bitácora de aprendizaje, en una tabla.
const celda = (t: unknown): string => String(t ?? "").replaceAll("|", "/").replace(/\s+/g, " ").trim();
const filas = bitacoras
  .flatMap((b) => b.aprendizaje.map((a) => ({ ...a, integrante: b.integrante })))
  .sort((a, b) => a.fecha.localeCompare(b.fecha))
  .map((a) => `| ${[a.fecha, a.integrante, a.necesitaba, a.fuente, a.hice, a.dificultad].map(celda).join(" | ")} |`);
if (filas.length > 0) {
  const cabecera = "# Bitácora de aprendizaje\n\n| Fecha | Integrante | Qué necesitaba aprender | Fuente | Qué hice | Dificultad y solución |\n|---|---|---|---|---|---|\n";
  fs.writeFileSync(path.join(RAIZ, "docs", "bitacora_aprendizaje.md"), cabecera + filas.join("\n") + "\n");
  console.log(`Aprendizaje: ${filas.length} entradas en docs/bitacora_aprendizaje.md`);
}

// 4. Validación (tabla de resultados del informe).
const resultado = validar(leerViajes(bd));
if (!resultado) {
  console.log("\nTodavía no hay viajes suficientes para validar.");
} else {
  const n = (x: number): string => x.toFixed(1).replace(".", ",");
  const fila = (nombre: string, f: (m: Metricas) => string): void =>
    console.log(nombre.padEnd(30) + f(resultado.puntual).padEnd(20) + f(resultado.basico).padEnd(20) + f(resultado.habitual));
  console.log(`\nValidación: ${resultado.calibracion} viajes para aprender y ${resultado.prueba} de prueba`);
  console.log("".padEnd(30) + "Puntual".padEnd(20) + "Cálculo básico".padEnd(20) + "Hora habitual");
  fila("EAM (min)", (m) => (m.eam === null ? "—" : n(m.eam)));
  fila("Llegadas a tiempo (%)", (m) => `${n(m.porcentaje)} [${m.intervalo.map((x) => x.toFixed(0)).join("–")}]`);
  fila("Mediana de min. sobrantes", (m) => n(m.medianaSobrante));
  const lluvia = efectoDeLluvia(bd);
  if (lluvia.length > 1) console.log("Lluvia: " + lluvia.map((l) => `${l.lluvia} ${n(l.minutos)} min (${l.viajes})`).join(" · "));
}

// 5. Viajes grabados con GPS: tiempo por tipo de tramo (Q8) y punto de bajada real frente al de Puntual (Q9).
const tiempos = tiemposPorTramo(bd);
if (tiempos.length > 0) {
  console.log("\nTramos de los viajes grabados con GPS (Q8)");
  for (const t of tiempos) {
    const nombre = t.tipo === "vehiculo" ? `en ${t.vehiculo}` : t.tipo === "pie" ? "a pie" : "espera";
    console.log(`  ${nombre.padEnd(14)} ${String(t.tramos).padStart(3)} tramos · ${String(t.minutos).padStart(5)} min · ${t.metros} m en promedio`);
  }
}
const bajadas = compararBajadas(bd);
if (bajadas.length > 0) {
  const metros = bajadas.map((b) => b.metros).sort((a, b) => a - b);
  const mediana = metros[Math.floor((metros.length - 1) / 2)]! / 2 + metros[Math.ceil((metros.length - 1) / 2)]! / 2;
  const cerca = metros.filter((m) => m <= 100).length;
  console.log(
    `\nPunto de bajada (Q9): ${bajadas.length} viajes; mediana ${mediana.toFixed(0)} m entre donde bajó y donde recomendaba Puntual; ` +
      `${cerca} a 100 m o menos.`,
  );
}
