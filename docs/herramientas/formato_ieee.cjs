// Ayudantes de formato IEEE (conferencia, A4, dos columnas) sobre la biblioteca docx.
// Lo usa generar_informe.cjs. Todas las medidas están en DXA (1440 = 1 pulgada).
const fs = require("fs");
const path = require("path");
const d = require("docx");

// Página A4 con los márgenes de la plantilla IEEE para A4.
const PAGINA = { ancho: 11906, alto: 16838 };
const MARGEN = { arriba: 1077, abajo: 1440, izquierda: 812, derecha: 812 };
const ESPACIO_COLUMNAS = 239;
const TEXTO = PAGINA.ancho - MARGEN.izquierda - MARGEN.derecha; // 10282
const COLUMNA = Math.floor((TEXTO - ESPACIO_COLUMNAS) / 2); // 5021

const FUENTE = "Times New Roman";
const MONO = "Courier New";
const T = { cuerpo: 20, tabla: 16, leyenda: 16, ref: 16, resumen: 18, titulo: 48, autor: 22, codigo: 14 };

// --- Texto con marcado mínimo ----------------------------------------------
// **negrita**  *cursiva*  `código`  [[pendiente]] (resaltado amarillo)  x_{sub}  x^{sup}
const PATRON = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[\[[^\]]+\]\]|_\{[^}]+\}|\^\{[^}]+\})/g;

// --- Citas IEEE: [@clave] se numera por orden de primera aparición en el documento ---
const citas = new Map();
function numeroCita(clave) {
  if (!citas.has(clave)) citas.set(clave, citas.size + 1);
  return citas.get(clave);
}

function runs(texto, base = {}) {
  const conCitas = String(texto).replace(/\[@([a-z0-9]+)\]/g, (_, clave) => `[${numeroCita(clave)}]`);
  const partes = conCitas.split(PATRON).filter((p) => p !== "");
  return partes.map((p) => {
    const op = { font: FUENTE, size: T.cuerpo, ...base };
    if (p.startsWith("**")) return new d.TextRun({ ...op, text: p.slice(2, -2), bold: true });
    if (p.startsWith("[[")) return new d.TextRun({ ...op, text: p.slice(2, -2), highlight: "yellow" });
    if (p.startsWith("_{")) return new d.TextRun({ ...op, text: p.slice(2, -1), subScript: true });
    if (p.startsWith("^{")) return new d.TextRun({ ...op, text: p.slice(2, -1), superScript: true });
    if (p.startsWith("`")) return new d.TextRun({ ...op, text: p.slice(1, -1), font: MONO, size: Math.round(op.size * 0.9) });
    if (p.startsWith("*") && p.length > 2) return new d.TextRun({ ...op, text: p.slice(1, -1), italics: true });
    return new d.TextRun({ ...op, text: p });
  });
}

// --- Párrafos ----------------------------------------------------------------
function parrafo(texto, op = {}) {
  return new d.Paragraph({
    alignment: op.alineacion ?? d.AlignmentType.JUSTIFIED,
    indent: op.sinSangria ? undefined : { firstLine: 204 },
    spacing: { before: 0, after: op.despues ?? 0, line: 240 },
    keepNext: op.keepNext,
    children: runs(texto, op.run),
  });
}

let contadorSeccion = 0;
let contadorSub = 0;
const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"];

function seccion(titulo) {
  contadorSub = 0;
  const numero = ROMANOS[contadorSeccion++];
  return new d.Paragraph({
    heading: d.HeadingLevel.HEADING_1,
    alignment: d.AlignmentType.CENTER,
    spacing: { before: 200, after: 100 },
    keepNext: true,
    children: [new d.TextRun({ text: `${numero}. ${titulo}`, font: FUENTE, size: T.cuerpo, smallCaps: true })],
  });
}

function seccionSinNumero(titulo) {
  return new d.Paragraph({
    heading: d.HeadingLevel.HEADING_1,
    alignment: d.AlignmentType.CENTER,
    spacing: { before: 200, after: 100 },
    keepNext: true,
    children: [new d.TextRun({ text: titulo, font: FUENTE, size: T.cuerpo, smallCaps: true })],
  });
}

function subseccion(titulo) {
  const letra = String.fromCharCode(65 + contadorSub++);
  return new d.Paragraph({
    heading: d.HeadingLevel.HEADING_2,
    spacing: { before: 120, after: 60 },
    keepNext: true,
    children: [new d.TextRun({ text: `${letra}. ${titulo}`, font: FUENTE, size: T.cuerpo, italics: true })],
  });
}

function vineta(texto, op = {}) {
  return new d.Paragraph({
    numbering: { reference: op.numerada ? (op.lista ?? "numeros") : "vinetas", level: 0 },
    alignment: d.AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: 20, line: 240 },
    children: runs(texto, op.run),
  });
}

// --- Ecuaciones ----------------------------------------------------------------
const m = {
  r: (t) => new d.MathRun(t),
  sub: (base, s) => new d.MathSubScript({ children: [new d.MathRun(base)], subScript: [new d.MathRun(s)] }),
  sup: (base, s) => new d.MathSuperScript({ children: [new d.MathRun(base)], superScript: [new d.MathRun(s)] }),
  subsup: (base, s, p) => new d.MathSubSuperScript({ children: [new d.MathRun(base)], subScript: [new d.MathRun(s)], superScript: [new d.MathRun(p)] }),
  frac: (num, den) => new d.MathFraction({ numerator: num, denominator: den }),
  par: (hijos) => new d.MathRoundBrackets({ children: hijos }),
  supDe: (hijos, s) => new d.MathSuperScript({ children: hijos, superScript: [new d.MathRun(s)] }),
  sumaSub: (hijos, abajo) => new d.MathSum({ children: hijos, subScript: [new d.MathRun(abajo)] }),
  suma: (hijos, abajo, arriba) => new d.MathSum({ children: hijos, subScript: [new d.MathRun(abajo)], superScript: [new d.MathRun(arriba)] }),
};

function ecuacion(numero, hijos, ancho = COLUMNA) {
  return new d.Paragraph({
    tabStops: [
      { type: d.TabStopType.CENTER, position: Math.floor(ancho / 2) },
      { type: d.TabStopType.RIGHT, position: ancho },
    ],
    spacing: { before: 80, after: 80 },
    keepLines: true,
    children: [
      new d.TextRun({ text: "\t", font: FUENTE, size: T.cuerpo }),
      new d.Math({ children: hijos }),
      new d.TextRun({ text: `\t(${numero})`, font: FUENTE, size: T.cuerpo }),
    ],
  });
}

// --- Tablas --------------------------------------------------------------------
const ROMANO_TABLA = (n) => ROMANOS[n - 1];
let contadorTabla = 0;

const LINEA = { style: d.BorderStyle.SINGLE, size: 6, color: "000000" };
const SIN = { style: d.BorderStyle.NONE, size: 0, color: "FFFFFF" };

function tabla(titulo, encabezado, filas, anchos, op = {}) {
  const n = ++contadorTabla;
  const total = anchos.reduce((a, b) => a + b, 0);
  const tam = op.tam ?? T.tabla;
  const celda = (texto, esEncabezado, ultimaFila, col) =>
    new d.TableCell({
      width: { size: anchos[col], type: d.WidthType.DXA },
      margins: { top: 30, bottom: 30, left: 60, right: 60 },
      borders: {
        top: esEncabezado ? LINEA : SIN,
        bottom: esEncabezado || ultimaFila ? LINEA : SIN,
        left: SIN,
        right: SIN,
      },
      verticalAlign: d.VerticalAlign.TOP,
      children: String(texto)
        .split("\n")
        .map(
          (linea) =>
            new d.Paragraph({
              alignment: op.alinear?.[col] ?? d.AlignmentType.LEFT,
              spacing: { before: 0, after: 0, line: 220 },
              children: runs(linea, { size: tam, bold: esEncabezado || undefined }),
            })
        ),
    });
  const filasTabla = [
    new d.TableRow({ tableHeader: true, cantSplit: true, children: encabezado.map((t, c) => celda(t, true, false, c)) }),
    ...filas.map(
      (fila, i) =>
        new d.TableRow({ cantSplit: true, children: fila.map((t, c) => celda(t, false, i === filas.length - 1, c)) })
    ),
  ];
  return [
    new d.Paragraph({
      alignment: d.AlignmentType.CENTER,
      spacing: { before: 160, after: 0 },
      keepNext: true,
      children: [new d.TextRun({ text: `TABLA ${ROMANO_TABLA(n)}`, font: FUENTE, size: T.leyenda })],
    }),
    new d.Paragraph({
      alignment: d.AlignmentType.CENTER,
      spacing: { before: 0, after: 60 },
      keepNext: true,
      children: [new d.TextRun({ text: titulo, font: FUENTE, size: T.leyenda, smallCaps: true })],
    }),
    new d.Table({
      width: { size: total, type: d.WidthType.DXA },
      columnWidths: anchos,
      alignment: d.AlignmentType.CENTER,
      rows: filasTabla,
    }),
    new d.Paragraph({ spacing: { before: 0, after: 100 }, children: [] }),
  ];
}

// --- Figuras --------------------------------------------------------------------
let contadorFigura = 0;
function figura(archivo, anchoCss, altoCss, leyenda, anchoPx = 330) {
  const n = ++contadorFigura;
  const alto = Math.round((anchoPx * altoCss) / anchoCss);
  return [
    new d.Paragraph({
      alignment: d.AlignmentType.CENTER,
      spacing: { before: 120, after: 40 },
      keepNext: true,
      children: [
        new d.ImageRun({
          type: "png",
          data: fs.readFileSync(archivo),
          transformation: { width: anchoPx, height: alto },
          altText: { title: `Fig. ${n}`, description: leyenda, name: path.basename(archivo) },
        }),
      ],
    }),
    new d.Paragraph({
      alignment: d.AlignmentType.JUSTIFIED,
      spacing: { before: 0, after: 140 },
      children: [new d.TextRun({ text: `Fig. ${n}.  `, font: FUENTE, size: T.leyenda }), ...runs(leyenda, { size: T.leyenda })],
    }),
  ];
}

// --- Bloques de código / pseudocódigo -------------------------------------------
function codigo(titulo, lineas, op = {}) {
  const tam = op.tam ?? T.codigo;
  const borde = { style: d.BorderStyle.SINGLE, size: 6, color: "000000", space: 2 };
  const cabecera = new d.Paragraph({
    spacing: { before: 120, after: 20 },
    keepNext: true,
    border: { top: borde, bottom: borde },
    children: runs(titulo, { size: T.leyenda }),
  });
  const cuerpo = lineas.map(
    (linea, i) =>
      new d.Paragraph({
        spacing: { before: 0, after: 0, line: 220 },
        keepNext: i < lineas.length - 1,
        keepLines: true,
        border: i === lineas.length - 1 ? { bottom: borde } : undefined,
        children: [new d.TextRun({ text: linea.length ? linea : " ", font: MONO, size: tam })],
      })
  );
  return [cabecera, ...cuerpo, new d.Paragraph({ spacing: { before: 0, after: 100 }, children: [] })];
}

// --- Referencias ------------------------------------------------------------------
function referencia(n, texto) {
  return new d.Paragraph({
    alignment: d.AlignmentType.JUSTIFIED,
    indent: { left: 360, hanging: 360 },
    spacing: { before: 0, after: 30 },
    tabStops: [{ type: d.TabStopType.LEFT, position: 360 }],
    children: [new d.TextRun({ text: `[${n}]\t`, font: FUENTE, size: T.ref }), ...runs(texto, { size: T.ref })],
  });
}

// --- Documento -------------------------------------------------------------------
function estilos() {
  return {
    default: {
      document: { run: { font: FUENTE, size: T.cuerpo } },
      heading1: { run: { font: FUENTE, size: T.cuerpo, bold: false, color: "000000" }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true } },
      heading2: { run: { font: FUENTE, size: T.cuerpo, bold: false, italics: true, color: "000000" }, paragraph: { spacing: { before: 120, after: 60 }, keepNext: true } },
    },
  };
}

function numeracion() {
  const nivel = (formato, texto) => [
    {
      level: 0,
      format: formato,
      text: texto,
      alignment: d.AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 288, hanging: 200 } }, run: { font: FUENTE, size: T.cuerpo } },
    },
  ];
  const config = [{ reference: "vinetas", levels: nivel(d.LevelFormat.BULLET, "•") }];
  for (const nombre of ["numeros", "objetivos", "contribuciones", "limites"]) {
    config.push({ reference: nombre, levels: nivel(d.LevelFormat.DECIMAL, "%1)") });
  }
  return { config };
}

function propiedadesSeccion(columnas, tipo) {
  return {
    type: tipo,
    page: {
      size: { width: PAGINA.ancho, height: PAGINA.alto },
      margin: { top: MARGEN.arriba, bottom: MARGEN.abajo, left: MARGEN.izquierda, right: MARGEN.derecha, footer: 600 },
    },
    column: columnas > 1 ? { count: columnas, space: ESPACIO_COLUMNAS, equalWidth: true } : { count: 1 },
  };
}

function piePagina(texto) {
  return {
    default: new d.Footer({
      children: [
        new d.Paragraph({
          alignment: d.AlignmentType.CENTER,
          children: [
            new d.TextRun({ text: `${texto}  ·  `, font: FUENTE, size: 14 }),
            new d.TextRun({ children: [d.PageNumber.CURRENT], font: FUENTE, size: 14 }),
          ],
        }),
      ],
    }),
  };
}

// Lista de referencias en el orden en que se citaron. Falla si una cita no tiene entrada.
function referencias(catalogo) {
  const sinEntrada = [...citas.keys()].filter((clave) => !(clave in catalogo));
  if (sinEntrada.length) throw new Error(`Citas sin referencia: ${sinEntrada.join(", ")}`);
  const sinCitar = Object.keys(catalogo).filter((clave) => !citas.has(clave));
  if (sinCitar.length) throw new Error(`Referencias que no se citan: ${sinCitar.join(", ")}`);
  return [...citas.entries()].map(([clave, n]) => referencia(n, catalogo[clave]));
}

module.exports = {
  referencias,
  d, T, FUENTE, MONO, COLUMNA, TEXTO,
  runs, parrafo, seccion, seccionSinNumero, subseccion, vineta, ecuacion, m,
  tabla, figura, codigo, referencia, estilos, numeracion, propiedadesSeccion, piePagina,
};
