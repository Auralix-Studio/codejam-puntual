// Ayudantes de formato APA 7 (trabajo de estudiante) sobre la biblioteca docx.
// Lo usa generar_informe.cjs. Medidas en DXA (1440 = 1 pulgada = 2,54 cm).
// Reglas aplicadas: A4 con márgenes de 2,54 cm; Times New Roman 12; doble espacio; sangría de 1,27 cm en la
// primera línea; texto alineado a la izquierda; número de página arriba a la derecha; títulos sin numerar
// (nivel 1 centrado en negrita, nivel 2 a la izquierda en negrita); tablas y figuras con número en negrita y
// título en cursiva encima; citas (Autor, año); referencias en orden alfabético con sangría francesa.
const fs = require("fs");
const path = require("path");
const d = require("docx");

const PAGINA = { ancho: 11906, alto: 16838 };
const MARGEN = 1440;
const TEXTO = PAGINA.ancho - 2 * MARGEN; // 9026
const COLUMNA = TEXTO;

const FUENTE = "Times New Roman";
const MONO = "Consolas";
const T = { cuerpo: 24, tabla: 20, leyenda: 24, ref: 24, resumen: 24, titulo: 24, autor: 24, codigo: 18 };
const DOBLE = 480;
const SIMPLE = 240;
const SANGRIA = 720;

// --- Citas APA ------------------------------------------------------------------------
// [@clave]  → (Autor, año)        [@!clave] → Autor (año)
// El catálogo se fija con usarCatalogo() antes de escribir texto: { clave: { cita: "Autor, año", ref: "..." } }.
let catalogo = {};
const citadas = new Set();
function usarCatalogo(c) {
  catalogo = c;
}
function cita(clave, narrativa) {
  const e = catalogo[clave];
  if (!e) throw new Error(`Cita sin referencia: ${clave}`);
  citadas.add(clave);
  if (!narrativa) return `(${e.cita})`;
  const i = e.cita.lastIndexOf(", ");
  return `${e.cita.slice(0, i)} (${e.cita.slice(i + 2)})`;
}

// --- Texto con marcado mínimo ----------------------------------------------
// **negrita**  *cursiva*  `código`  [[pendiente]] (resaltado amarillo)  x_{sub}  x^{sup}
const PATRON = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[\[[^\]]+\]\]|_\{[^}]+\}|\^\{[^}]+\})/g;

function runs(texto, base = {}) {
  const conCitas = String(texto).replace(/\[@(!?)([a-z0-9]+)\]/g, (_, n, clave) => cita(clave, n === "!"));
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
    alignment: op.alineacion ?? d.AlignmentType.LEFT,
    indent: op.sinSangria ? undefined : { firstLine: SANGRIA },
    spacing: { before: 0, after: 0, line: DOBLE },
    keepNext: op.keepNext,
    pageBreakBefore: op.nuevaPagina,
    children: runs(texto, op.run),
  });
}

function titulo(texto, nivel, op = {}) {
  return new d.Paragraph({
    heading: nivel === 1 ? d.HeadingLevel.HEADING_1 : d.HeadingLevel.HEADING_2,
    alignment: nivel === 1 ? d.AlignmentType.CENTER : d.AlignmentType.LEFT,
    spacing: { before: 0, after: 0, line: DOBLE },
    keepNext: true,
    pageBreakBefore: op.nuevaPagina,
    children: [new d.TextRun({ text: texto, font: FUENTE, size: T.cuerpo, bold: true })],
  });
}
const seccion = (t, op) => titulo(t, 1, op);
const seccionSinNumero = (t, op) => titulo(t, 1, op);
const subseccion = (t, op) => titulo(t, 2, op);

function vineta(texto, op = {}) {
  return new d.Paragraph({
    numbering: { reference: op.numerada ? (op.lista ?? "numeros") : "vinetas", level: 0 },
    alignment: d.AlignmentType.LEFT,
    spacing: { before: 0, after: 0, line: DOBLE },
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

function ecuacion(numero, hijos, ancho = TEXTO) {
  return new d.Paragraph({
    tabStops: [
      { type: d.TabStopType.CENTER, position: Math.floor(ancho / 2) },
      { type: d.TabStopType.RIGHT, position: ancho },
    ],
    spacing: { before: 0, after: 0, line: DOBLE },
    keepLines: true,
    children: [
      new d.TextRun({ text: "\t", font: FUENTE, size: T.cuerpo }),
      new d.Math({ children: hijos }),
      new d.TextRun({ text: `\t(${numero})`, font: FUENTE, size: T.cuerpo }),
    ],
  });
}

// --- Número y título de tablas y figuras (APA: número en negrita, título en cursiva, ambos encima) ---
function rotulo(etiqueta, tituloTexto) {
  return [
    new d.Paragraph({
      spacing: { before: 240, after: 0, line: DOBLE },
      keepNext: true,
      children: [new d.TextRun({ text: etiqueta, font: FUENTE, size: T.cuerpo, bold: true })],
    }),
    new d.Paragraph({
      spacing: { before: 0, after: 0, line: DOBLE },
      keepNext: true,
      children: runs(tituloTexto, { italics: true }),
    }),
  ];
}
function nota(texto) {
  return new d.Paragraph({
    spacing: { before: 60, after: 240, line: SIMPLE },
    children: [new d.TextRun({ text: "Nota. ", font: FUENTE, size: T.tabla, italics: true }), ...runs(texto, { size: T.tabla })],
  });
}

// --- Tablas --------------------------------------------------------------------
let contadorTabla = 0;
const LINEA = { style: d.BorderStyle.SINGLE, size: 6, color: "000000" };
const SIN = { style: d.BorderStyle.NONE, size: 0, color: "FFFFFF" };

// Los anchos se escalan al ancho del texto. op.nota agrega una nota general debajo.
function tabla(tituloTexto, encabezado, filas, anchosOriginales, op = {}) {
  const n = ++contadorTabla;
  const suma = anchosOriginales.reduce((a, b) => a + b, 0);
  const anchos = anchosOriginales.map((a) => Math.floor((a * TEXTO) / suma));
  const total = anchos.reduce((a, b) => a + b, 0);
  const tam = op.tam ?? T.tabla;
  const celda = (texto, esEncabezado, ultimaFila, col) =>
    new d.TableCell({
      width: { size: anchos[col], type: d.WidthType.DXA },
      margins: { top: 40, bottom: 40, left: 80, right: 80 },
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
              alignment: op.alinear?.[col] ?? (esEncabezado ? d.AlignmentType.CENTER : d.AlignmentType.LEFT),
              spacing: { before: 0, after: 0, line: SIMPLE },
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
    ...rotulo(`Tabla ${n}`, tituloTexto),
    new d.Table({
      width: { size: total, type: d.WidthType.DXA },
      columnWidths: anchos,
      alignment: d.AlignmentType.LEFT,
      rows: filasTabla,
    }),
    op.nota ? nota(op.nota) : new d.Paragraph({ spacing: { before: 0, after: 240 }, children: [] }),
  ];
}

// --- Figuras --------------------------------------------------------------------
let contadorFigura = 0;
function figura(archivo, anchoCss, altoCss, tituloTexto, notaTexto, anchoPx = 470) {
  const n = ++contadorFigura;
  let ancho = anchoPx;
  let alto = Math.round((ancho * altoCss) / anchoCss);
  if (alto > 620) {
    ancho = Math.round((ancho * 620) / alto);
    alto = 620;
  }
  // A pedido del equipo: nada encima de la imagen; debajo, «Figura N.» con el título y la descripción.
  const descripcion = notaTexto ? `${tituloTexto}: ${notaTexto.charAt(0).toLowerCase()}${notaTexto.slice(1)}` : `${tituloTexto}.`;
  return [
    new d.Paragraph({
      alignment: d.AlignmentType.CENTER,
      spacing: { before: 240, after: 60 },
      keepNext: true,
      children: [
        new d.ImageRun({
          type: "png",
          data: fs.readFileSync(archivo),
          transformation: { width: ancho, height: alto },
          altText: { title: `Figura ${n}`, description: tituloTexto, name: path.basename(archivo) },
        }),
      ],
    }),
    new d.Paragraph({
      spacing: { before: 0, after: 240, line: SIMPLE },
      children: [new d.TextRun({ text: `Figura ${n}. `, font: FUENTE, size: T.tabla, bold: true }), ...runs(descripcion, { size: T.tabla })],
    }),
  ];
}

// --- Bloques de código / pseudocódigo -------------------------------------------
function codigo(tituloTexto, lineas, op = {}) {
  const tam = op.tam ?? T.codigo;
  const borde = { style: d.BorderStyle.SINGLE, size: 6, color: "000000", space: 2 };
  const cabecera = new d.Paragraph({
    spacing: { before: 240, after: 40, line: SIMPLE },
    keepNext: true,
    border: { top: borde, bottom: borde },
    children: runs(tituloTexto, { size: T.tabla }),
  });
  const cuerpo = lineas.map(
    (linea, i) =>
      new d.Paragraph({
        spacing: { before: 0, after: 0, line: SIMPLE },
        keepNext: i < lineas.length - 1,
        keepLines: true,
        border: i === lineas.length - 1 ? { bottom: borde } : undefined,
        children: [new d.TextRun({ text: linea.length ? linea : " ", font: MONO, size: tam })],
      })
  );
  return [cabecera, ...cuerpo, new d.Paragraph({ spacing: { before: 0, after: 240 }, children: [] })];
}

// --- Referencias ------------------------------------------------------------------
function referencia(texto) {
  return new d.Paragraph({
    alignment: d.AlignmentType.LEFT,
    indent: { left: SANGRIA, hanging: SANGRIA },
    spacing: { before: 0, after: 0, line: DOBLE },
    children: runs(texto),
  });
}

// Lista en orden alfabético. Falla si una referencia no se cita en el texto.
function referencias() {
  const sinCitar = Object.keys(catalogo).filter((clave) => !citadas.has(clave));
  if (sinCitar.length) throw new Error(`Referencias que no se citan: ${sinCitar.join(", ")}`);
  const orden = (s) => s.replace(/[*“”"]/g, "");
  return Object.values(catalogo)
    .map((e) => e.ref)
    .sort((a, b) => orden(a).localeCompare(orden(b), "es", { sensitivity: "base" }))
    .map(referencia);
}

// --- Documento -------------------------------------------------------------------
function estilos() {
  return {
    default: {
      document: { run: { font: FUENTE, size: T.cuerpo }, paragraph: { spacing: { line: DOBLE } } },
      heading1: { run: { font: FUENTE, size: T.cuerpo, bold: true, color: "000000" }, paragraph: { spacing: { before: 0, after: 0, line: DOBLE }, keepNext: true } },
      heading2: { run: { font: FUENTE, size: T.cuerpo, bold: true, italics: false, color: "000000" }, paragraph: { spacing: { before: 0, after: 0, line: DOBLE }, keepNext: true } },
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
      style: { paragraph: { indent: { left: SANGRIA * 1.5, hanging: 360 } }, run: { font: FUENTE, size: T.cuerpo } },
    },
  ];
  const config = [{ reference: "vinetas", levels: nivel(d.LevelFormat.BULLET, "•") }];
  for (const nombre of ["numeros", "objetivos", "contribuciones", "limites"]) {
    config.push({ reference: nombre, levels: nivel(d.LevelFormat.DECIMAL, "%1.") });
  }
  return { config };
}

function propiedadesSeccion(_columnas, tipo) {
  return {
    type: tipo,
    page: {
      size: { width: PAGINA.ancho, height: PAGINA.alto },
      margin: { top: MARGEN, bottom: MARGEN, left: MARGEN, right: MARGEN, header: 708, footer: 708 },
    },
  };
}

// APA (estudiante): solo el número de página, arriba a la derecha, en todas las páginas.
function encabezadoPagina() {
  return {
    default: new d.Header({
      children: [
        new d.Paragraph({
          alignment: d.AlignmentType.RIGHT,
          children: [new d.TextRun({ children: [d.PageNumber.CURRENT], font: FUENTE, size: T.cuerpo })],
        }),
      ],
    }),
  };
}

module.exports = {
  usarCatalogo, referencias,
  d, T, FUENTE, MONO, COLUMNA, TEXTO, DOBLE, SANGRIA,
  runs, parrafo, seccion, seccionSinNumero, subseccion, vineta, ecuacion, m, nota,
  tabla, figura, codigo, referencia, estilos, numeracion, propiedadesSeccion, encabezadoPagina,
};
