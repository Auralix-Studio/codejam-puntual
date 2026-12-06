// Pruebas de puntual.db con los resultados de Campus: carga de la red, guardado de escenarios y
// las consultas Q4 y Q5 de bd/consultas.sql. Usan una base en memoria.
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RespuestaCampus } from "../src/compartido/api.ts";
import { abrirBase, cargarRed, compararEscenarios, guardarEscenario, tramosMasSaturados } from "../src/datos/datos.ts";
import { ESCENARIO_ESCALONADO, ESCENARIO_UNICO, prepararCampus, simularEscenario, type ConfigCampus } from "../src/nucleo/campus.ts";
import { puntosDeBajada, ubicarLugar } from "../src/nucleo/contexto.ts";
import { generarPoblacion, zonasDelSector } from "../src/nucleo/poblacion.ts";
import { crearServicio } from "../src/servidor/planificador.ts";
import { crearServidor } from "../src/servidor/servidor.ts";
import { UPLA, redDelSector } from "./ayuda.ts";

describe("D3. Resultados de Campus en puntual.db", () => {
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
  const unico = simularEscenario(rc, poblacion, ESCENARIO_UNICO, config);
  const escalonado = simularEscenario(rc, poblacion, ESCENARIO_ESCALONADO, config);
  const bd = abrirBase(":memory:");
  cargarRed(bd, rc);
  const idUnico = guardarEscenario(bd, rc, unico, poblacion.length);
  guardarEscenario(bd, rc, escalonado, poblacion.length);

  it("carga la red completa una sola vez", () => {
    const contar = (tabla: string): number => Number((bd.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n);
    expect(contar("nodo")).toBe(ctx.red.nodos.length);
    expect(contar("tramo")).toBe(ctx.red.tramos.length);
    cargarRed(bd, rc); // no duplica
    expect(contar("tramo")).toBe(ctx.red.tramos.length);
  });

  it("Q5 da los mismos minutos perdidos que la simulación y ordena de menor a mayor", () => {
    const q5 = compararEscenarios(bd);
    expect(q5.map((f) => f.nombre)).toEqual(["escalonado", "unico"]);
    expect(q5[1]!.minutos_perdidos).toBeCloseTo(unico.minutosPerdidos, 0);
    expect(q5[0]!.minutos_perdidos).toBeCloseTo(escalonado.minutosPerdidos, 0);
    expect(q5[1]!.exposicion).toBeCloseTo(unico.exposicion, -1);
  });

  it("Q4 devuelve los diez tramos más saturados, en orden", () => {
    const q4 = tramosMasSaturados(bd, idUnico, "07:00");
    expect(q4).toHaveLength(10);
    for (let i = 1; i < q4.length; i++) expect(q4[i]!.saturacion).toBeLessThanOrEqual(q4[i - 1]!.saturacion);
  });

  it("guardar otra vez el mismo escenario lo reemplaza", () => {
    guardarEscenario(bd, rc, unico, poblacion.length);
    expect(compararEscenarios(bd)).toHaveLength(2);
  });
});

describe("GET /api/campus", () => {
  const servidor = crearServidor(crearServicio(redDelSector(), new Map()), ":memory:");
  let base = "";
  beforeAll(async () => {
    await new Promise<void>((listo) => servidor.listen(0, "127.0.0.1", listo));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((listo) => servidor.close(() => listo())));

  it("compara los escenarios, marca la población como simulada y lista puntos críticos", async () => {
    const res = await fetch(`${base}/api/campus`);
    expect(res.status).toBe(200);
    const r = (await res.json()) as RespuestaCampus;
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.poblacion.simulada).toBe(true);
    expect(r.escenarios.map((e) => e.nombre)).toEqual(["unico", "escalonado"]);
    expect(r.escenarios.every((e) => e.franjas.length === 3)).toBe(true);
    expect(r.criticos.length).toBeGreaterThan(0);
    expect(new Set(r.criticos.map((c) => c.tramo)).size).toBe(r.criticos.length);
  });
});
