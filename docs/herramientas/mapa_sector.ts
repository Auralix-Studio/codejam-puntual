// Genera la figura del sector de estudio (red vial real de OpenStreetMap) como SVG.
// Ejecutar desde la carpeta docs (Node 22.18 o superior ejecuta TypeScript directamente):
//   node herramientas/mapa_sector.ts
// Entrada : ../datos/red.json
// Salida  : figuras/fuentes/mapa.html
import fs from "node:fs";
import path from "node:path";

type Punto = [lat: number, lon: number];
type Tramo = { tipo: string; veh: boolean; geom: Punto[] };
type Lugar = { tipo: string; nombre: string; lat: number; lon: number };
type Red = { tramos: Tramo[]; lugares: Lugar[] };

const DOCS = path.resolve(import.meta.dirname, "..");
const ENTRADA = path.join(DOCS, "..", "datos", "red.json");
const SALIDA = path.join(DOCS, "figuras", "fuentes", "mapa.html");

const LAT_MAX = -12.03;
const LON_MIN = -75.228;
const ESCALA = 10224.0; // píxeles por grado (500 px para 0,050 grados de longitud)
const COS_LAT = 0.9781; // coseno de 12 grados: corrige la longitud a distancia real

const VIAS_PRINCIPALES = new Set(["trunk", "primary", "secondary", "trunk_link", "primary_link"]);

const redondear1 = (v: number): number => Math.round(v * 10) / 10;
const xDe = (lon: number): number => redondear1((lon - LON_MIN) * COS_LAT * ESCALA);
const yDe = (lat: number): number => redondear1((LAT_MAX - lat) * ESCALA);

const polilinea = (geom: Punto[], clase: string): string =>
  `<polyline class='${clase}' points='${geom.map(([lat, lon]) => `${xDe(lon)},${yDe(lat)}`).join(" ")}'/>`;

const red: Red = JSON.parse(fs.readFileSync(ENTRADA, "utf8"));

const principales: string[] = [];
const locales: string[] = [];
const peatonales: string[] = [];
for (const tramo of red.tramos) {
  if (VIAS_PRINCIPALES.has(tramo.tipo)) principales.push(polilinea(tramo.geom, "p"));
  else if (tramo.veh) locales.push(polilinea(tramo.geom, "l"));
  else peatonales.push(polilinea(tramo.geom, "w"));
}

const marcas: string[] = [];
for (const lugar of red.lugares) {
  if (lugar.tipo !== "universidad") continue;
  const x = xDe(lugar.lon);
  const y = yDe(lugar.lat);
  const esUpla = lugar.nombre.includes("Peruana Los Andes") && !lugar.nombre.includes("Pos");
  if (esUpla) {
    marcas.push(`<circle cx='${x}' cy='${y}' r='9' class='upla'/>`);
    marcas.push(`<text x='${x + 13}' y='${y + 5}' class='rotulo'>UPLA (destino)</text>`);
  } else {
    marcas.push(`<circle cx='${x}' cy='${y}' r='5' class='uni'/>`);
  }
}

// Plaza de la Constitución (centro de Huancayo), referencia de orientación.
const cx = xDe(-75.2103);
const cy = yDe(-12.0686);
marcas.push(`<rect x='${cx - 5}' y='${cy - 5}' width='10' height='10' class='centro'/>`);
marcas.push(`<text x='${cx + 9}' y='${cy + 4}' class='rotulo'>Centro</text>`);

const partes = [
  "<!doctype html><html><head><meta charset='utf-8'><link rel='stylesheet' href='estilo.css'>",
  "<style>.l{stroke:#b9bec6;stroke-width:0.7;fill:none}.w{stroke:#c9cdd3;stroke-width:0.5;fill:none;stroke-dasharray:2 2}.p{stroke:#1a1a1a;stroke-width:2.2;fill:none}.upla{fill:#1f4e79;stroke:#fff;stroke-width:2}.uni{fill:#ffffff;stroke:#1f4e79;stroke-width:2}.centro{fill:#1a1a1a}.rotulo{font-size:14px;font-weight:bold;fill:#1a1a1a;paint-order:stroke;stroke:#fff;stroke-width:4px}.ley{font-size:12px;fill:#1a1a1a}</style></head><body>",
  "<svg width='500' height='596' viewBox='0 0 500 596'><defs><clipPath id='marco'><rect width='500' height='532'/></clipPath></defs>",
  // Las calles se recortan al marco: algunos tramos de OSM salen del área de estudio.
  "<g clip-path='url(#marco)'>",
  peatonales.join(""),
  locales.join(""),
  principales.join(""),
  marcas.join(""),
  "</g><rect width='500' height='532' fill='none' stroke='#1a1a1a'/>",
  // Flecha norte (arriba a la izquierda, sobre fondo blanco).
  "<rect x='10' y='10' width='30' height='40' fill='#fff' stroke='#1a1a1a'/><path d='M25,16 L32,40 L25,34 L18,40 Z' fill='#1a1a1a'/><text x='25' y='48' text-anchor='middle' style='font-size:9px;font-weight:bold'>N</text>",
  // Leyenda en dos filas, escala (1 km = 0,009 grados de latitud = 92 px) y atribución de OpenStreetMap (ODbL).
  "<line x1='10' y1='548' x2='34' y2='548' class='p'/><text x='40' y='552' class='ley'>Vía principal</text>",
  "<line x1='124' y1='548' x2='148' y2='548' class='l' style='stroke-width:1.5'/><text x='154' y='552' class='ley'>Vía local</text>",
  "<line x1='222' y1='548' x2='246' y2='548' class='w' style='stroke-width:1.5'/><text x='252' y='552' class='ley'>Peatonal</text>",
  "<line x1='388' y1='548' x2='480' y2='548' stroke='#1a1a1a' stroke-width='2'/><line x1='388' y1='543' x2='388' y2='553' stroke='#1a1a1a'/><line x1='480' y1='543' x2='480' y2='553' stroke='#1a1a1a'/><text x='420' y='541' class='ley'>1 km</text>",
  "<circle cx='16' cy='568' r='5' class='upla'/><text x='26' y='572' class='ley'>UPLA</text><circle cx='80' cy='568' r='5' class='uni'/><text x='90' y='572' class='ley'>Otra universidad</text><rect x='190' y='563' width='10' height='10' class='centro'/><text x='206' y='572' class='ley'>Centro (Plaza de la Constitución)</text>",
  "<text x='496' y='590' text-anchor='end' style='font-size:10px;fill:#333'>© colaboradores de OpenStreetMap (ODbL)</text>",
  "</svg></body></html>",
];

fs.writeFileSync(SALIDA, partes.join(""));
console.log(
  `mapa.html: ${principales.length} tramos principales, ${locales.length} locales, ${peatonales.length} peatonales`
);
