// Mide el núcleo de Puntual en la red real y deja las distancias para compararlas con la referencia.
// Ejecutar desde la raíz:   npm run medir
// Luego:                    python herramientas/referencia_dijkstra.py
import fs from "node:fs";
import path from "node:path";
import { prepararRed, puntosDeBajada, ubicar, ubicarLugar } from "../src/nucleo/contexto.ts";
import { dijkstra } from "../src/nucleo/dijkstra.ts";
import { aHora, aMinutos } from "../src/nucleo/horas.ts";
import { leerRed } from "../src/nucleo/red.ts";
import { planificarSalida } from "../src/nucleo/salida.ts";

const RAIZ = path.resolve(import.meta.dirname, "..");
const SALIDA_DISTANCIAS = path.join(RAIZ, "herramientas", "distancias_ts.json");
const megabytes = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const t0 = performance.now();
const red = leerRed(path.join(RAIZ, "datos", "red.json"));
const ctx = prepararRed(red);
const t1 = performance.now();

// Tres búsquedas desde orígenes fijos, con la longitud como peso (igual que la referencia en Python).
const largo = Float64Array.from(red.tramos, (t) => t.largo);
const origenes = [0, 1000, 3000].map((k) => {
  const nodos = [...ctx.componente.keys()].filter((u) => ctx.componente[u] === 1);
  return nodos[k]!;
});
const t2 = performance.now();
const busquedas = origenes.map((o) => dijkstra(ctx.vehicular, [[o, 0]], largo));
const t3 = performance.now();

fs.writeFileSync(
  SALIDA_DISTANCIAS,
  JSON.stringify(origenes.map((o, i) => ({ origen: o, distancias: [...busquedas[i]!.costo].map((d) => (d === Infinity ? null : d)) })))
);

// Ejemplo completo: taxi desde el centro a la UPLA, entrada 7:00, sin historial.
const consulta = {
  origen: ubicar(ctx, -12.0686, -75.2103),
  destino: ubicarLugar(ctx, "Universidad Peruana Los Andes"),
  candidatos: puntosDeBajada(ctx, ["paradero", "estacionamiento"]),
  condiciones: { minuto: 0, lluvia: "sin" as const, perfil: "equilibrada" as const, modo: "taxi" as const },
};
const t4 = performance.now();
const plan = planificarSalida(ctx, consulta, aMinutos("07:00"), 1.15);
const conLluvia = planificarSalida(ctx, { ...consulta, condiciones: { ...consulta.condiciones, lluvia: "intensa" } }, aMinutos("07:00"), 1.15);
const t5 = performance.now();
const memoria = process.memoryUsage();

const alcanzados = busquedas.map((b) => b.costo.filter((d) => d !== Infinity).length);
console.log(`Red: ${red.nodos.length} nodos, ${red.tramos.length} tramos; componente fuerte: ${ctx.componente.reduce((s, x) => s + x, 0)} nodos`);
console.log(`Lectura y preparación de la red: ${(t1 - t0).toFixed(0)} ms`);
console.log(`Tres búsquedas de Dijkstra: ${(t3 - t2).toFixed(1)} ms; nodos alcanzados: ${alcanzados.join(", ")}`);
console.log(`Dos planes de salida (normal y con lluvia intensa): ${(t5 - t4).toFixed(0)} ms, ${plan.calculos + conLluvia.calculos} rutas calculadas`);
console.log(`Memoria: ${megabytes(memoria.rss)} en total (RSS), ${megabytes(memoria.heapUsed)} de montón de JavaScript`);
const r = plan.recomendada!;
console.log(
  `Taxi centro → UPLA, entrada 7:00: salir a las ${aHora(r.salida)} (viaje ${r.minutosViaje.toFixed(1)} min: ` +
    `${r.viaje.minutos.vehiculo.toFixed(1)} en taxi, ${r.viaje.minutos.pieFinal.toFixed(1)} a pie; ` +
    `${r.viaje.directo ? "baja en la puerta" : `baja en el nodo ${r.viaje.bajada}`})`
);
const rl = conLluvia.recomendada!;
console.log(
  `Con lluvia intensa: salir a las ${aHora(rl.salida)}; aviso: ` +
    (conLluvia.aviso ? `${conLluvia.aviso.minutosAntes} min antes por ${conLluvia.aviso.causas.join(", ")}` : "ninguno")
);
console.log(`Distancias guardadas en ${path.relative(RAIZ, SALIDA_DISTANCIAS)}`);
