// Pruebas de Puntual Campus: casos C1 a C3 del informe y el escenario de la hipótesis H1.
import { describe, expect, it } from "vitest";
import {
  bpr,
  ESCENARIO_ESCALONADO,
  ESCENARIO_UNICO,
  exposicionEnCruces,
  prepararCampus,
  puntosCriticos,
  repartirEnFranjas,
  saturacionDeTramo,
  simularEscenario,
  simularFranja,
  type ConfigCampus,
} from "../src/nucleo/campus.ts";
import { prepararRed, puntosDeBajada, ubicarLugar } from "../src/nucleo/contexto.ts";
import { ESTUDIANTES_SIMULADOS, MEZCLA_MODOS } from "../src/nucleo/parametros.ts";
import { cantidadesPorModo, generarPoblacion, zonasDelSector, type Estudiante } from "../src/nucleo/poblacion.ts";
import { UPLA, redDelSector, redPequena } from "./ayuda.ts";

const enTaxi = (nodos: number[]): Estudiante[] => nodos.map((nodo) => ({ modo: "taxi", zona: 0, nodo }));

describe("C1. Grafo en embudo", () => {
  // Tres barrios (0, 1, 2) llegan al nodo 3; de ahí una sola calle (el cuello, 3 → 4) lleva a la
  // universidad, en el nodo 5.
  const red = redPequena(6, [
    { u: 0, v: 3, largo: 400 },
    { u: 1, v: 3, largo: 400 },
    { u: 2, v: 3, largo: 400 },
    { u: 3, v: 4, largo: 300, tipo: "living_street", nombre: "Cuello" },
    { u: 4, v: 5, largo: 100 },
  ]);
  const rc = prepararCampus(prepararRed(red));
  const config: ConfigCampus = { destino: 5, candidatosTaxi: [], candidatosAuto: [], paraderosCombi: [] };
  const estudiantes = enTaxi(Array.from({ length: 90 }, (_, i) => i % 3));

  it("el cuello tiene la mayor carga y la mayor saturación", () => {
    const r = simularFranja(rc, estudiantes, 420, config);
    const cargas = Array.from(r.carga);
    expect(r.carga[3]).toBe(90);
    expect(Math.max(...cargas)).toBe(r.carga[3]);
    const saturaciones = red.tramos.map((t) => saturacionDeTramo(rc, r, t.id));
    expect(Math.max(...saturaciones)).toBe(saturaciones[3]);
  });

  it("cerrar el cuello deja a todos sin ruta: es el primer punto crítico", () => {
    const r = simularFranja(rc, estudiantes, 420, config);
    const criticos = puntosCriticos(rc, r, config);
    const cuello = criticos.find((p) => p.tramo === 3)!;
    expect(cuello.usuarios).toBe(90);
    expect(cuello.sinRuta).toBe(90);
  });

  it("con una ruta alternativa, la asignación por grupos desvía parte del tránsito al saturarse el cuello", () => {
    const conAlternativa = redPequena(7, [
      ...red.tramos.map((t) => ({ ...t })),
      { u: 3, v: 6, largo: 1000 },
      { u: 6, v: 5, largo: 1000 },
    ]);
    const rc2 = prepararCampus(prepararRed(conAlternativa));
    const r = simularFranja(rc2, enTaxi(Array.from({ length: 300 }, (_, i) => i % 3)), 420, config);
    expect(r.carga[3]).toBeGreaterThan(0);
    expect(r.carga[5]).toBeGreaterThan(0); // 3 → 6, la alternativa
    expect(r.carga[3]! + r.carga[5]!).toBe(300);
  });
});

describe("C2. Función BPR", () => {
  it("con el volumen igual a la capacidad da 1,15 × t0", () => {
    expect(bpr(4, 350, 350)).toBeCloseTo(4 * 1.15, 12);
  });

  it("sin volumen da t0 y crece con la cuarta potencia", () => {
    expect(bpr(4, 0, 350)).toBe(4);
    expect(bpr(1, 200, 100)).toBeCloseTo(1 + 0.15 * 16, 12);
  });
});

describe("C3. Conservación de la asignación (red real, población simulada)", () => {
  const ctx = redDelSector();
  const rc = prepararCampus(ctx);
  const destino = ubicarLugar(ctx, UPLA);
  const poblacion = generarPoblacion(ctx, zonasDelSector(ctx), destino);
  const config: ConfigCampus = {
    destino,
    candidatosTaxi: puntosDeBajada(ctx, ["paradero", "estacionamiento"]),
    candidatosAuto: puntosDeBajada(ctx, ["estacionamiento"]),
    paraderosCombi: puntosDeBajada(ctx, ["paradero"]),
  };

  it("la población tiene N estudiantes con la mezcla de modos exacta", () => {
    expect(poblacion).toHaveLength(ESTUDIANTES_SIMULADOS);
    const esperadas = cantidadesPorModo(ESTUDIANTES_SIMULADOS, MEZCLA_MODOS);
    for (const modo of ["pie", "combi", "taxi", "auto"] as const) {
      expect(poblacion.filter((e) => e.modo === modo)).toHaveLength(esperadas[modo]);
    }
  });

  it("con la misma semilla sale la misma población", () => {
    expect(generarPoblacion(ctx, zonasDelSector(ctx), destino)).toEqual(poblacion);
  });

  it("repartir en franjas usa a cada estudiante exactamente una vez", () => {
    const partes = repartirEnFranjas(poblacion, ESCENARIO_ESCALONADO.franjas.map((f) => f.fraccion));
    expect(partes.reduce((s, p) => s + p.length, 0)).toBe(poblacion.length);
    expect(new Set(partes.flat())).toEqual(new Set(poblacion));
  });

  it("en cada escenario, asignados + sin ruta = N", () => {
    for (const escenario of [ESCENARIO_UNICO, ESCENARIO_ESCALONADO]) {
      const r = simularEscenario(rc, poblacion, escenario, config);
      const total = r.franjas.reduce(
        (s, f) => s + f.sinRuta + Object.values(f.asignados).reduce((a, b) => a + b, 0),
        0,
      );
      expect(total).toBe(ESTUDIANTES_SIMULADOS);
    }
  });

  it("H1 con la población simulada: escalonar baja los minutos perdidos y la exposición", () => {
    const unico = simularEscenario(rc, poblacion, ESCENARIO_UNICO, config);
    const escalonado = simularEscenario(rc, poblacion, ESCENARIO_ESCALONADO, config);
    expect(escalonado.minutosPerdidos).toBeLessThan(unico.minutosPerdidos);
    expect(escalonado.exposicion).toBeLessThan(unico.exposicion);
    // Los cruces solo se cuentan donde se unen tres o más tramos peatonales.
    for (const c of exposicionEnCruces(rc, unico.franjas[0]!)) expect(c.exposicion).toBe(c.peatones * c.vehiculos);
  });
});
