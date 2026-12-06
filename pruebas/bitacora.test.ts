// Pruebas de la bitácora: revisión del archivo de la app, carga en puntual.db y métricas.
// Los viajes de estas pruebas son inventados para comprobar el código: no son resultados reales.
import { describe, expect, it } from "vitest";
import {
  aLineaDeArchivo,
  cargarBitacora,
  compararBajadas,
  leerViajes,
  minutosBasicos,
  razonesDe,
  tiemposPorTramo,
  validarBitacora,
  type EntornoCarga,
} from "../src/datos/bitacora.ts";
import { abrirBase, cargarRed } from "../src/datos/datos.ts";
import { prepararCampus } from "../src/nucleo/campus.ts";
import { puntosDeBajada, ubicarLugar } from "../src/nucleo/contexto.ts";
import { zonasDelSector } from "../src/nucleo/poblacion.ts";
import { intervaloWilson, separarPorTiempo, validar, type ViajeReal } from "../src/nucleo/validacion.ts";
import { trazarLinea } from "../src/servidor/lineas.ts";
import { CENTRO, UPLA, redDelSector } from "./ayuda.ts";

const ctx = redDelSector();
const entorno: EntornoCarga = {
  ctx,
  zonas: zonasDelSector(ctx),
  lineas: new Map(),
  candidatosTaxi: puntosDeBajada(ctx, ["paradero", "estacionamiento"]),
  candidatosAuto: puntosDeBajada(ctx, ["estacionamiento"]),
};
const abrir = () => {
  const bd = abrirBase(":memory:");
  cargarRed(bd, prepararCampus(ctx));
  return bd;
};

const archivo = (cambios: object = {}) => ({
  formato: "puntual-bitacora",
  version: 1,
  consentimiento: true,
  alias: "est-1",
  integrante: "Prueba",
  modo: "taxi",
  perfil: "equilibrada",
  zona: CENTRO,
  clases: [{ id: "c1", curso: "Algoritmos", destino: UPLA, dia: 3, hora: "07:00" }],
  viajes: [
    { clase: "c1", fecha: "2026-12-03", salida: "06:40", llegada: "06:58", modo: "taxi", lluvia: "sin" },
    { clase: "c1", fecha: "2026-12-04", salida: "06:30", llegada: "06:49", modo: "taxi", lluvia: "ligera", incidentes: "obra" },
  ],
  aprendizaje: [],
  lineas: [],
  ...cambios,
});
const viaje = (cambios: object) => ({ ...archivo().viajes[0], ...cambios });

describe("V1. El archivo de la app se revisa antes de guardarlo", () => {
  it("acepta un archivo correcto", () => {
    expect(validarBitacora(archivo()).alias).toBe("est-1");
  });

  it.each([
    ["sin consentimiento", { consentimiento: false }, "consentimiento"],
    ["otro formato", { formato: "x" }, "formato"],
    ["llegada antes de la salida", { viajes: [viaje({ llegada: "06:30" })] }, "después de la salida"],
    ["hora imposible", { viajes: [viaje({ llegada: "25:00" })] }, "hora inválida"],
    ["clase inexistente", { viajes: [viaje({ clase: "c9" })] }, "clase no existe"],
    ["combi sin línea", { viajes: [viaje({ modo: "combi" })] }, "línea de combi"],
    ["modo desconocido", { viajes: [viaje({ modo: "cohete" })] }, "modo desconocido"],
  ])("rechaza: %s", (_, cambios, mensaje) => {
    expect(() => validarBitacora(archivo(cambios))).toThrow(mensaje);
  });
});

describe("V2. Carga de viajes en puntual.db", () => {
  it("guarda los viajes con sus minutos reales, estimados y básicos", () => {
    const bd = abrir();
    expect(cargarBitacora(bd, entorno, validarBitacora(archivo()))).toEqual({ alias: "est-1", guardados: 2, omitidos: [] });
    const viajes = leerViajes(bd);
    expect(viajes.map((v) => v.real)).toEqual([18, 19]);
    // El básico no cambia con la lluvia; la estimación de Puntual sí.
    expect(viajes[0]!.basico).toBe(viajes[1]!.basico);
    expect(viajes[1]!.estimado).toBeGreaterThan(viajes[0]!.estimado);
    expect(razonesDe(bd, "est-1")[0]).toBeCloseTo(18 / viajes[0]!.estimado, 6);
  });

  it("cargar otra vez reemplaza, no duplica", () => {
    const bd = abrir();
    cargarBitacora(bd, entorno, validarBitacora(archivo()));
    cargarBitacora(bd, entorno, validarBitacora(archivo()));
    expect(leerViajes(bd)).toHaveLength(2);
  });

  it("omite con su motivo el viaje en una combi sin mapear", () => {
    const r = cargarBitacora(abrir(), entorno, validarBitacora(archivo({ viajes: [viaje({ modo: "combi", linea: "X" })] })));
    expect(r.guardados).toBe(0);
    expect(r.omitidos[0]!.motivo).toContain("no está mapeada");
  });

  it("si algo falla, no queda nada a medias", () => {
    const bd = abrir();
    const malo = archivo({ clases: [{ id: "c1", curso: "A", destino: "Lugar inexistente", dia: 0, hora: "07:00" }] });
    expect(() => cargarBitacora(bd, entorno, validarBitacora(malo))).toThrow("no está en la red");
    expect(bd.prepare("SELECT COUNT(*) AS n FROM estudiante").get()).toEqual({ n: 0 });
  });

  it("rechaza una zona fuera del área de estudio", () => {
    expect(() => cargarBitacora(abrir(), entorno, validarBitacora(archivo({ zona: { lat: -12.3, lon: -75.2 } })))).toThrow("fuera del área");
  });

  it("el cálculo básico es distancia entre velocidad fija", () => {
    const destino = ubicarLugar(ctx, UPLA);
    const z = entorno.zonas[0]!;
    // A pie (4,8 km/h) y en vehículo (20 km/h) usan grafos distintos, pero ambos dan tiempos positivos.
    expect(minutosBasicos(ctx, z.nodoVehiculo, destino, "taxi")).toBeGreaterThan(0);
    expect(minutosBasicos(ctx, z.nodoPeatonal, destino, "pie")!).toBeGreaterThan(minutosBasicos(ctx, z.nodoVehiculo, destino, "taxi")!);
  });
});

describe("V3. Una línea de combi mapeada con la app", () => {
  it("se convierte, se traza en la red y permite cargar viajes en combi", () => {
    const upla = ctx.red.lugares.find((l) => l.nombre === UPLA)!;
    const puntos = [
      { ...CENTRO, paradero: true },
      { lat: CENTRO.lat + 0.0001, lon: CENTRO.lon, paradero: false }, // a 11 m: sobra
      { lat: -12.0555, lon: -75.2, paradero: true },
      { lat: -12.3, lon: -75.2, paradero: true }, // fuera del área
      { lat: upla.lat, lon: upla.lon, paradero: true },
    ];
    const enArchivo = aLineaDeArchivo(ctx, { nombre: "Prueba", frecuencia: 6, puntos });
    expect(enArchivo.puntosDePaso).toHaveLength(3);
    const lineas = new Map([["Prueba", trazarLinea(ctx, enArchivo)]]);
    const bd = abrir();
    const r = cargarBitacora(bd, { ...entorno, lineas }, validarBitacora(archivo({ modo: "combi", linea: "Prueba", viajes: [viaje({ modo: "combi", linea: "Prueba", llegada: "07:20" })] })));
    expect(r).toMatchObject({ guardados: 1, omitidos: [] });
    expect(bd.prepare("SELECT COUNT(*) AS n FROM linea_parada WHERE es_paradero = 1").get()).toEqual({ n: 3 });
  });
});

describe("V4. Métricas de la validación (valores calculados a mano)", () => {
  const real = (i: number, cambios: Partial<ViajeReal> = {}): ViajeReal => ({
    estudiante: "est-1",
    fecha: `2026-12-${String(i).padStart(2, "0")}`,
    salida: "06:30",
    llegada: "06:50",
    entrada: "07:00",
    real: 20,
    estimado: 18,
    basico: 10,
    ...cambios,
  });

  it("separa el 70 % más antiguo, aunque lleguen desordenados", () => {
    const { calibracion, prueba } = separarPorTiempo([10, 3, 1, 7, 2, 9, 4, 6, 8, 5].map((i) => real(i)));
    expect(calibracion.map((v) => Number(v.fecha.slice(-2)))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(prueba).toHaveLength(3);
  });

  it("compara Puntual, el básico y la hora habitual", () => {
    // 10 viajes: 7 para aprender (menos de 10, así que q = 1,15) y 3 de prueba.
    const viajes = Array.from({ length: 10 }, (_, i) => real(i + 1));
    viajes[9] = real(10, { real: 30, llegada: "07:05" });
    const v = validar(viajes)!;
    expect(v.margenes["est-1"]).toBe(1.15);
    // Puntual tenía 18 × 1,15 + 5 = 25,7 min: sobran 5,7; 5,7 y −4,3.
    expect(v.puntual.aTiempo).toBe(2);
    expect(v.puntual.medianaSobrante).toBeCloseTo(5.7, 6);
    expect(v.puntual.eam).toBeCloseTo((2 + 2 + 12) / 3, 6);
    // Básico: 10 + 5 = 15 min, llega tarde las tres veces.
    expect(v.basico.aTiempo).toBe(0);
    expect(v.habitual).toMatchObject({ aTiempo: 2, eam: null, medianaSobrante: 10 });
  });

  it("con pocos viajes no inventa resultados", () => {
    expect(validar([])).toBeNull();
    expect(validar([real(1)])).toBeNull();
  });

  it("el intervalo de Wilson de 8 en 10 es 49–94 %, como en el informe", () => {
    const [a, b] = intervaloWilson(8, 10);
    expect(Math.round(a)).toBe(49);
    expect(Math.round(b)).toBe(94);
  });
});

describe("V5. Viaje grabado con GPS: tramos, punto de bajada y privacidad", () => {
  const upla = () => ctx.red.lugares.find((l) => l.nombre === UPLA)!;
  // Espera en el centro, taxi hasta cerca de la UPLA y unos minutos a pie hasta la puerta del aula.
  const grabado = (cambios: object = {}) => {
    const u = upla();
    const cerca = { lat: u.lat - 0.002, lon: u.lon };
    return viaje({
      salida: "06:40",
      llegada: "07:00",
      recorrido: [
        [CENTRO.lat, CENTRO.lon, 0, 8],
        [cerca.lat, cerca.lon, 1050, 6],
        [u.lat, u.lon, 1210, 5],
      ],
      tramos: [
        { tipo: "espera", inicio: "06:40:00", fin: "06:41:00", metros: 0, desde: CENTRO, hasta: CENTRO, lugar: "Plaza" },
        { tipo: "vehiculo", vehiculo: "taxi", inicio: "06:41:00", fin: "06:57:30", metros: 3800, desde: CENTRO, hasta: cerca, lugar: "Urano" },
        { tipo: "pie", inicio: "06:57:30", fin: "07:00:10", metros: 220, desde: cerca, hasta: { lat: u.lat, lon: u.lon } },
      ],
      ...cambios,
    });
  };
  const tramosDe = () => (grabado() as { tramos: object[] }).tramos;
  const tramo = (cambios: object) => [{ ...tramosDe()[1], ...cambios }];

  it.each([
    ["tramo en vehículo sin vehículo", { tramos: tramo({ vehiculo: undefined }) }, "no dice cuál"],
    ["colectivo sin línea", { tramos: tramo({ vehiculo: "colectivo" }) }, "falta la línea del tramo"],
    ["tramos desordenados", { tramos: [...tramosDe()].reverse() }, "no están en orden"],
    ["hora sin segundos", { tramos: tramo({ fin: "06:57" }) }, "hora de tramo inválida"],
    ["recorrido mal formado", { recorrido: [[CENTRO.lat, CENTRO.lon]] }, "recorrido"],
  ])("rechaza: %s", (_, cambios, mensaje) => {
    expect(() => validarBitacora(archivo({ version: 2, viajes: [grabado(cambios)] }))).toThrow(mensaje);
  });

  it("guarda los tramos, los minutos reales con segundos y el punto de bajada recomendado", () => {
    const bd = abrir();
    const r = cargarBitacora(bd, entorno, validarBitacora(archivo({ version: 2, viajes: [grabado()] })));
    expect(r).toMatchObject({ guardados: 1, omitidos: [] });
    expect(leerViajes(bd)[0]!.real).toBeCloseTo((60 * 20 + 10) / 60, 6); // 06:40:00 → 07:00:10
    const filas = bd.prepare("SELECT tipo, vehiculo, nodo_subida, nodo_bajada, lugar FROM viaje_tramo ORDER BY orden").all();
    expect(filas.map((f) => f.tipo)).toEqual(["espera", "vehiculo", "pie"]);
    expect(filas[1]!.nodo_bajada).not.toBeNull();
    expect(filas[1]!.lugar).toBe("Urano");
    // Privacidad: los tramos a pie y de espera no guardan nodos; el recorrido no se guarda en ninguna tabla.
    expect([filas[0]!.nodo_subida, filas[0]!.nodo_bajada, filas[2]!.nodo_subida, filas[2]!.nodo_bajada]).toEqual([null, null, null, null]);
    const tiempos = tiemposPorTramo(bd);
    expect(tiempos.find((t) => t.tipo === "vehiculo")!.minutos).toBe(16.5);
    const bajadas = compararBajadas(bd);
    expect(bajadas).toHaveLength(1);
    expect(bajadas[0]!.metros).toBeGreaterThanOrEqual(0);
  });

  it("B1 borra también los tramos del estudiante", () => {
    const bd = abrir();
    cargarBitacora(bd, entorno, validarBitacora(archivo({ version: 2, viajes: [grabado()] })));
    bd.prepare("DELETE FROM estudiante WHERE alias = ?").run("est-1");
    expect(bd.prepare("SELECT COUNT(*) AS n FROM viaje_tramo").get()).toEqual({ n: 0 });
  });

  it("SQLite rechaza un tramo a pie con vehículo", () => {
    const bd = abrir();
    cargarBitacora(bd, entorno, validarBitacora(archivo({ version: 2, viajes: [grabado()] })));
    const id = (bd.prepare("SELECT id FROM viaje").get() as { id: number }).id;
    expect(() =>
      bd.prepare("INSERT INTO viaje_tramo (viaje_id, orden, tipo, vehiculo, inicio, fin, metros) VALUES (?, 9, 'pie', 'taxi', '07:01:00', '07:02:00', 10)").run(id),
    ).toThrow();
  });
});
