// Resumen de la encuesta de Google Forms (archivo CSV exportado de la hoja de respuestas).
// Solo produce totales y porcentajes: ninguna respuesta individual ni texto libre sale de aquí.
// Las columnas se reconocen por el número de la pregunta («5. ¿Cómo llegas…»), así que el resumen
// sigue funcionando si se corrige la redacción de una pregunta en el formulario.
//
// Hay dos versiones del formulario:
//   v1 (aplicada desde el 2 dic. 2026): 11 preguntas; modo en la 5.
//   v2 (formulario nuevo, desde el 3 dic. 2026): 36 preguntas; medio principal en la 13.
// Se reconoce la versión por las columnas: la v2 tiene la pregunta 34.
// Responsable: Maricielo Cerrón (datos), con Jhonstyn Vega (encuesta).

/** Menos respuestas válidas que esto: no se muestran porcentajes (serían engañosos y podrían identificar). */
export const MINIMO_PARA_MOSTRAR = 5;

type ModoCampus = "pie" | "combi" | "taxi" | "auto";

/**
 * Opciones de modo de cada versión, en el orden del formulario, y cómo entran en Puntual Campus
 * (que simula combi, taxi, auto y a pie). El colectivo y el mototaxi cuentan como taxi: son autos o
 * motos que llevan a pocas personas y cada uno suma un vehículo en la puerta. Lo demás es «Otro».
 */
export const MODOS_V1: Readonly<Record<string, ModoCampus>> = {
  "A pie": "pie",
  "Combi o bus": "combi",
  Colectivo: "taxi",
  Taxi: "taxi",
  Mototaxi: "taxi",
  "Auto propio": "auto",
  Moto: "auto",
};
export const MODOS_V2: Readonly<Record<string, ModoCampus>> = {
  "A pie todo el camino": "pie",
  Combi: "combi",
  "Bus o coaster": "combi",
  Colectivo: "taxi",
  Taxi: "taxi",
  Mototaxi: "taxi",
  "Auto propio": "auto",
  "Me llevan en auto": "auto",
  "Moto propia": "auto",
};

export type ResumenEncuesta = {
  version: 1 | 2;
  respuestas: number;
  /** Aceptaron participar (y, en la v2, son mayores de edad y tienen clases en la Ciudad Universitaria). */
  validas: number;
  /** v2: cuántos quedaron fuera por ser menores de 18 o no tener clases presenciales. */
  fueraDeAlcance: number;
  /** Hay suficientes respuestas para mostrar porcentajes (≥ MINIMO_PARA_MOSTRAR). */
  suficiente: boolean;
  modos: { modo: string; n: number; pct: number }[];
  /** Mezcla de modos para Puntual Campus (fracciones que suman 1; sin «Otro»). */
  modosCampus: Record<ModoCampus, number>;
  /** Horas de entrada más frecuentes ("hh:mm"), de mayor a menor. */
  entradas: { hora: string; n: number; pct: number }[];
  salidaMediana: string | null;
  minutosMediana: number | null;
  /** Percentil 80 de los minutos de viaje declarados. */
  minutosP80: number | null;
  /** % que llegó tarde al menos una vez en las últimas dos semanas. */
  tardePct: number | null;
  /** % que baja antes de la puerta, entre quienes llegan en vehículo. */
  bajanAntesPct: number | null;
  /** % que usaría una recomendación de hora de salida (v1: «Sí»; v2: 4 o 5 en la escala de 1 a 5). */
  usariaPct: number | null;
  /** v1: «¿Aceptarías cambiar 15 min tu entrada?» (sí / depende / no), en %. */
  escalonado: { si: number; depende: number; no: number } | null;
  /** v2: «Si se moviera 15 min la entrada de algunos grupos, ¿cómo te afectaría?», en %. */
  efectoEscalonado: { beneficia: number; noAfecta: number; perjudica: number; noSabe: number } | null;
  distritos: { distrito: string; n: number }[];
  /** Mediana de días por semana en la Ciudad Universitaria. */
  diasMediana: number | null;
  /** v2: causa principal de la tardanza, de más a menos frecuente (solo quienes llegaron tarde). */
  causasTardanza: { causa: string; pct: number }[];
  /** v2: % que siente riesgo de atropello con frecuencia (4 o 5 en la escala de 1 a 5). */
  riesgoCrucePct: number | null;
  /** v2: % que tiene internet móvil siempre durante el viaje. */
  internetSiemprePct: number | null;
  /** v2: % que usa más de un vehículo (pregunta 17: 2 o más). */
  variosVehiculosPct: number | null;
};

// ---------------------------------------------------------------------------------------------
// CSV (RFC 4180: comillas dobles, comas y saltos de línea dentro de comillas)

export const leerCsv = (texto: string): string[][] => {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;
  const t = texto.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(campo);
      if (fila.some((x) => x.trim() !== "")) filas.push(fila);
      fila = [];
      campo = "";
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x.trim() !== "")) filas.push(fila);
  return filas;
};

// ---------------------------------------------------------------------------------------------

/** "7:00:00", "07:00", "7:00:00 a. m.", "7:30 p. m." → minutos desde las 0:00; null si no se entiende. */
export const minutosDeHora = (valor: string): number | null => {
  const m = /^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?\s*(?:m\.?)?\s*$/i.exec(valor.replace(/ | /g, " "));
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const sufijo = m[3]?.toLowerCase();
  if (sufijo === "p" && h < 12) h += 12;
  if (sufijo === "a" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
};

const hhmm = (minutos: number): string => `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

const cuantil = (valores: number[], q: number): number | null => {
  if (valores.length === 0) return null;
  const v = [...valores].sort((a, b) => a - b);
  const pos = (v.length - 1) * q;
  const abajo = Math.floor(pos);
  return v[abajo]! + (v[Math.ceil(pos)]! - v[abajo]!) * (pos - abajo);
};

const pct = (parte: number, total: number): number => (total === 0 ? 0 : Math.round((100 * parte) / total));
const normal = (s: string): string => s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Número de cada pregunta en cada versión del formulario. */
const PREGUNTAS = {
  1: { consentimiento: "1", edad: "", alcance: "", distrito: "3a", entrada: "4", dias: "4b", modo: "5", vehiculos: "", salida: "7a", minutos: "7b", tarde: "8", causa: "", bajada: "9a", riesgo: "", internet: "", usaria: "11a", escalonado: "11b" },
  2: { consentimiento: "1", edad: "2", alcance: "3", distrito: "7", entrada: "10", dias: "9", modo: "13", vehiculos: "17", salida: "19", minutos: "20", tarde: "26", causa: "27", bajada: "23", riesgo: "28", internet: "32", usaria: "33", escalonado: "34" },
} as const;

export const resumirEncuesta = (texto: string): ResumenEncuesta => {
  const [cabecera = [], ...filas] = leerCsv(texto);
  /** Índice de la columna cuya pregunta empieza con ese número ("5", "7b"…); −1 si no está. */
  const columna = (numero: string): number =>
    numero === "" ? -1 : cabecera.findIndex((t) => new RegExp(`^\\s*${numero}[.)]`, "i").test(t));
  const version: 1 | 2 = columna("34") !== -1 ? 2 : 1;
  const p = PREGUNTAS[version];
  const col = Object.fromEntries(Object.entries(p).map(([k, n]) => [k, columna(n)])) as Record<keyof typeof p, number>;
  if (col.consentimiento === -1 || col.modo === -1) {
    throw new Error(`El CSV no parece la hoja de respuestas de la encuesta: faltan las columnas «1.» y «${p.modo}.».`);
  }
  const valor = (fila: string[], i: number): string => (i === -1 ? "" : (fila[i] ?? "").trim());
  const acepto = filas.filter((f) => normal(valor(f, col.consentimiento)).startsWith("si"));
  const enAlcance = (f: string[]): boolean =>
    version === 1 || (!normal(valor(f, col.edad)).startsWith("menos") && !normal(valor(f, col.alcance)).startsWith("no"));
  const validas = acepto.filter(enAlcance);
  const n = validas.length;

  // Modos.
  const tabla = version === 1 ? MODOS_V1 : MODOS_V2;
  const nombres = Object.keys(tabla);
  const cuenta = new Map<string, number>([...nombres, "Otro"].map((m) => [m, 0]));
  for (const f of validas) {
    const m = valor(f, col.modo);
    if (!m) continue;
    const base = normal(m.replace(/\s*\([^)]*\)\s*$/, ""));
    const conocido = nombres.find((x) => normal(x) === normal(m) || normal(x) === base) ?? "Otro";
    cuenta.set(conocido, cuenta.get(conocido)! + 1);
  }
  const conModo = [...cuenta.values()].reduce((a, b) => a + b, 0);
  // Se listan las opciones del formulario que alguien marcó (en la v1, «Mototaxi» no era opción).
  const modos = [...cuenta].filter(([, k]) => k > 0).map(([modo, k]) => ({ modo, n: k, pct: pct(k, conModo) }));
  const campus: Record<ModoCampus, number> = { pie: 0, combi: 0, taxi: 0, auto: 0 };
  for (const m of nombres) campus[tabla[m]!] += cuenta.get(m)!;
  const sinOtro = conModo - cuenta.get("Otro")!;
  const fraccion = (x: number): number => (sinOtro ? x / sinOtro : 0);
  const modosCampus = { pie: fraccion(campus.pie), combi: fraccion(campus.combi), taxi: fraccion(campus.taxi), auto: fraccion(campus.auto) };

  // Horas.
  const horasEntrada = validas.map((f) => minutosDeHora(valor(f, col.entrada))).filter((x): x is number => x !== null);
  const porHora = new Map<number, number>();
  for (const h of horasEntrada) porHora.set(h, (porHora.get(h) ?? 0) + 1);
  const entradas = [...porHora]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([h, k]) => ({ hora: hhmm(h), n: k, pct: pct(k, horasEntrada.length) }));
  const salidas = validas.map((f) => minutosDeHora(valor(f, col.salida))).filter((x): x is number => x !== null);
  const salidaMediana = cuantil(salidas, 0.5);
  const minutos = validas
    .map((f) => Number(valor(f, col.minutos).replace(",", ".")))
    .filter((x) => Number.isFinite(x) && x >= 1 && x <= 180);

  // Preguntas de opción.
  const respondieron = (i: number): string[] => validas.map((f) => normal(valor(f, i))).filter((x) => x !== "");
  const tarde = respondieron(col.tarde);
  const bajada = respondieron(col.bajada).filter((x) => !x.startsWith("llego a pie"));
  const usaria = respondieron(col.usaria);
  const escalonado = respondieron(col.escalonado);
  const escala = (xs: string[]): number[] => xs.map(Number).filter((x) => x >= 1 && x <= 5);
  const usariaEscala = escala(usaria);

  const distritos = new Map<string, number>();
  for (const f of validas) {
    const d = valor(f, col.distrito);
    if (d) distritos.set(d, (distritos.get(d) ?? 0) + 1);
  }
  const dias = validas.map((f) => Number(valor(f, col.dias))).filter((x) => Number.isInteger(x) && x >= 1 && x <= 7);

  // Solo v2.
  const causas = new Map<string, number>();
  for (const f of validas) {
    const c = valor(f, col.causa);
    if (c) causas.set(c, (causas.get(c) ?? 0) + 1);
  }
  const totalCausas = [...causas.values()].reduce((a, b) => a + b, 0);
  const riesgo = escala(respondieron(col.riesgo));
  const internet = respondieron(col.internet);
  const vehiculos = respondieron(col.vehiculos);

  return {
    version,
    respuestas: filas.length,
    validas: n,
    fueraDeAlcance: acepto.length - n,
    suficiente: n >= MINIMO_PARA_MOSTRAR,
    modos,
    modosCampus,
    entradas,
    salidaMediana: salidaMediana === null ? null : hhmm(Math.round(salidaMediana)),
    minutosMediana: cuantil(minutos, 0.5),
    minutosP80: cuantil(minutos, 0.8),
    tardePct: tarde.length ? pct(tarde.filter((x) => x !== "ninguna").length, tarde.length) : null,
    bajanAntesPct: bajada.length ? pct(bajada.filter((x) => x.startsWith("antes")).length, bajada.length) : null,
    usariaPct:
      version === 1
        ? usaria.length
          ? pct(usaria.filter((x) => x === "si").length, usaria.length)
          : null
        : usariaEscala.length
          ? pct(usariaEscala.filter((x) => x >= 4).length, usariaEscala.length)
          : null,
    escalonado:
      version === 1 && escalonado.length
        ? {
            si: pct(escalonado.filter((x) => x === "si").length, escalonado.length),
            depende: pct(escalonado.filter((x) => x === "depende").length, escalonado.length),
            no: pct(escalonado.filter((x) => x === "no").length, escalonado.length),
          }
        : null,
    efectoEscalonado:
      version === 2 && escalonado.length
        ? {
            beneficia: pct(escalonado.filter((x) => x.startsWith("me beneficiaria")).length, escalonado.length),
            noAfecta: pct(escalonado.filter((x) => x.startsWith("no me afectaria")).length, escalonado.length),
            perjudica: pct(escalonado.filter((x) => x.startsWith("me perjudicaria")).length, escalonado.length),
            noSabe: pct(escalonado.filter((x) => x.startsWith("no se")).length, escalonado.length),
          }
        : null,
    distritos: [...distritos].sort((a, b) => b[1] - a[1]).map(([distrito, k]) => ({ distrito, n: k })),
    diasMediana: cuantil(dias, 0.5),
    causasTardanza: [...causas].sort((a, b) => b[1] - a[1]).map(([causa, k]) => ({ causa, pct: pct(k, totalCausas) })),
    riesgoCrucePct: riesgo.length ? pct(riesgo.filter((x) => x >= 4).length, riesgo.length) : null,
    internetSiemprePct: internet.length ? pct(internet.filter((x) => x === "siempre").length, internet.length) : null,
    variosVehiculosPct: vehiculos.length ? pct(vehiculos.filter((x) => x !== "1").length, vehiculos.length) : null,
  };
};
