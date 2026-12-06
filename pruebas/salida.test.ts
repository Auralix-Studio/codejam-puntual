// Casos P1 a P4 del plan de pruebas (Tabla IX) y el ejemplo resuelto a mano (Sec. V-D del informe).
import { describe, expect, it } from "vitest";
import { ubicar, ubicarLugar } from "../src/nucleo/contexto.ts";
import { aHora, aMinutos } from "../src/nucleo/horas.ts";
import { MARGEN_SIN_HISTORIAL } from "../src/nucleo/parametros.ts";
import { errorAbsolutoMedio, margenDePuntualidad, percentil } from "../src/nucleo/prediccion.ts";
import { horaMasTardia, planificarSalida } from "../src/nucleo/salida.ts";
import { CENTRO, UPLA, condiciones, redDelSector } from "./ayuda.ts";

const SIETE = aMinutos("07:00");

describe("Horas", () => {
  it("convierte entre hh:mm y minutos", () => {
    expect(aMinutos("06:20")).toBe(380);
    expect(aHora(375)).toBe("06:15");
    expect(() => aMinutos("7am")).toThrow();
    expect(() => aMinutos("29:59")).toThrow();
  });
});

describe("P1. Entrada 7:00, T = 30, sin historial", () => {
  it("sale a las 6:20", () => {
    const resultado = horaMasTardia({ entrada: SIETE, margen: MARGEN_SIN_HISTORIAL, tiempoDeViaje: () => 30 });
    expect(aHora(resultado!.salida)).toBe("06:20");
  });
});

describe("P2. Igual con lluvia ligera", () => {
  it("sale a las 6:15 (T = 30 × 1,15 = 34,5)", () => {
    const resultado = horaMasTardia({ entrada: SIETE, margen: MARGEN_SIN_HISTORIAL, tiempoDeViaje: () => 30 * 1.15 });
    expect(aHora(resultado!.salida)).toBe("06:15");
  });
});

describe("P3. Diez viajes más lentos de lo estimado", () => {
  it("q sube y la salida se adelanta", () => {
    const razones = [1.2, 1.25, 1.3, 1.22, 1.35, 1.28, 1.31, 1.26, 1.4, 1.24];
    const q = margenDePuntualidad(razones);
    expect(q).toBeGreaterThan(MARGEN_SIN_HISTORIAL);
    const conHistorial = horaMasTardia({ entrada: SIETE, margen: q, tiempoDeViaje: () => 30 })!;
    const sinHistorial = horaMasTardia({ entrada: SIETE, margen: MARGEN_SIN_HISTORIAL, tiempoDeViaje: () => 30 })!;
    expect(conHistorial.salida).toBeLessThan(sinHistorial.salida);
  });
});

describe("P4. Menos de 10 viajes", () => {
  it("usa q = 1,15", () => {
    expect(margenDePuntualidad([1.5, 1.6, 1.7])).toBe(1.15);
    expect(margenDePuntualidad([])).toBe(1.15);
  });
});

describe("Percentil 80 con interpolación lineal (tipo 7)", () => {
  it("coincide con PERCENTIL.INC de Excel", () => {
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.8)).toBeCloseTo(8.2, 12);
    expect(percentil([3, 1, 2], 0.5)).toBe(2);
    expect(percentil([5], 0.8)).toBe(5);
  });

  it("calcula el error absoluto medio (9)", () => {
    expect(errorAbsolutoMedio([30, 40], [33, 38])).toBe(2.5);
  });
});

describe("Búsqueda de la salida", () => {
  it("informa que no hay solución si el viaje no cabe en la ventana de 120 min", () => {
    expect(horaMasTardia({ entrada: SIETE, margen: 1.15, tiempoDeViaje: () => 200 })).toBeNull();
  });

  it("informa que no hay solución si no existe ruta", () => {
    expect(horaMasTardia({ entrada: SIETE, margen: 1.15, tiempoDeViaje: () => null })).toBeNull();
  });
});

describe("Plan de salida en la red real", () => {
  const ctx = redDelSector();
  const consulta = {
    origen: ubicar(ctx, CENTRO.lat, CENTRO.lon),
    destino: ubicarLugar(ctx, UPLA),
    condiciones: condiciones({ minuto: 0 }),
  };

  it("calcula una ruta por franja de 15 minutos, no una por minuto", () => {
    const plan = planificarSalida(ctx, consulta, SIETE, 1.15);
    expect(plan.recomendada).not.toBeNull();
    // Dos búsquedas (hoy y habitual), cada una con a lo más 9 franjas en 120 minutos.
    expect(plan.calculos).toBeLessThanOrEqual(18);
    expect(plan.aviso).toBeNull();
  });

  it("con lluvia intensa sale antes y avisa la causa si son 5 minutos o más", () => {
    const sinLluvia = planificarSalida(ctx, consulta, SIETE, 1.15);
    const conLluvia = planificarSalida(ctx, { ...consulta, condiciones: condiciones({ minuto: 0, lluvia: "intensa" }) }, SIETE, 1.15);
    expect(conLluvia.recomendada!.salida).toBeLessThanOrEqual(sinLluvia.recomendada!.salida);
    const diferencia = sinLluvia.recomendada!.salida - conLluvia.recomendada!.salida;
    if (diferencia >= 5) expect(conLluvia.aviso?.causas).toContain("lluvia intensa");
    else expect(conLluvia.aviso).toBeNull();
  });
});
