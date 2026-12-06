// Genera los activos de la red para la app de bitácora:
//   npm run catalogo-app
// - bitacora_app/assets/catalogo.json: destinos, coordenadasDestinos, zonas (250 m) y líneas mapeadas.
// - bitacora_app/assets/mapa.json.gz: red vial compacta de Huancayo para el mapa offline de respaldo.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { prepararRed } from "../src/nucleo/contexto.ts";
import { zonasDelSector } from "../src/nucleo/poblacion.ts";
import { leerRed } from "../src/nucleo/red.ts";

const RAIZ = path.resolve(import.meta.dirname, "..");
const red = leerRed(path.join(RAIZ, "datos", "red.json"));
const ctx = prepararRed(red);

const destinos = [...new Set(red.lugares.filter((l) => l.tipo === "universidad" && l.nombre).map((l) => l.nombre))].sort();
const coordenadasDestinos: Record<string, { lat: number; lon: number }> = {};
for (const nombre of destinos) {
  const l = red.lugares.find((x) => x.tipo === "universidad" && x.nombre === nombre);
  if (l) coordenadasDestinos[nombre] = { lat: +l.lat.toFixed(6), lon: +l.lon.toFixed(6) };
}
const zonas = zonasDelSector(ctx).map((z) => ({ nombre: z.nombre, lat: +z.lat.toFixed(6), lon: +z.lon.toFixed(6) }));
const rutaLineas = path.join(RAIZ, "datos", "lineas_combi.json");
const lineas = fs.existsSync(rutaLineas) ? (JSON.parse(fs.readFileSync(rutaLineas, "utf8")) as { nombre: string }[]).map((l) => l.nombre) : [];

const salida = path.join(RAIZ, "bitacora_app", "assets", "catalogo.json");
fs.writeFileSync(salida, JSON.stringify({ destinos, coordenadasDestinos, zonas, lineas }) + "\n");

// Mapa compacto para uso offline en la app (coordenadas enteras ×1e5).
const principales = new Set(["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link"]);
let latMin = Infinity, latMax = -Infinity, lonMin = Infinity, lonMax = -Infinity;
const porNombre = new Map<string, { lat: number; lon: number; largo: number }[]>();
const vias: [number, number[]][] = [];

for (const t of red.tramos) {
  const clase = principales.has(t.tipo) ? 2 : t.veh ? 1 : 0;
  const pts: number[] = [];
  for (const [lat, lon] of t.geom) {
    if (lat < latMin) latMin = lat;
    if (lat > latMax) latMax = lat;
    if (lon < lonMin) lonMin = lon;
    if (lon > lonMax) lonMax = lon;
    pts.push(Math.round(lat * 1e5), Math.round(lon * 1e5));
  }
  vias.push([clase, pts]);
  if (clase === 2 && t.nombre && t.geom.length >= 2) {
    const mid = t.geom[Math.floor(t.geom.length / 2)]!;
    const lista = porNombre.get(t.nombre) ?? [];
    lista.push({ lat: mid[0], lon: mid[1], largo: t.largo });
    porNombre.set(t.nombre, lista);
  }
}

const calles: [string, number, number][] = [];
for (const [nombre, segs] of porNombre) {
  segs.sort((a, b) => a.lat - b.lat || a.lon - b.lon);
  const centro = segs[Math.floor(segs.length / 2)]!;
  calles.push([nombre, Math.round(centro.lat * 1e5), Math.round(centro.lon * 1e5)]);
}
const lugares: [string, string, number, number][] = red.lugares.map((l) => [
  l.tipo[0]!,
  l.nombre || "",
  Math.round(l.lat * 1e5),
  Math.round(l.lon * 1e5),
]);
const mapaGz = zlib.gzipSync(
  JSON.stringify({
    limites: [+latMin.toFixed(5), +latMax.toFixed(5), +lonMin.toFixed(5), +lonMax.toFixed(5)],
    vias,
    calles,
    lugares,
  }),
  { level: 9 },
);
const salidaMapa = path.join(RAIZ, "bitacora_app", "assets", "mapa.json.gz");
fs.writeFileSync(salidaMapa, mapaGz);

console.log(
  `catalogo.json: ${destinos.length} destinos, ${zonas.length} zonas, ${lineas.length} líneas | mapa.json.gz: ${vias.length} vías, ${calles.length} avenidas, ${(mapaGz.length / 1024).toFixed(1)} KB`,
);
