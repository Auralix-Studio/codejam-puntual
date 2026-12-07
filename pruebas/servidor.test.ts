// Pruebas del servidor local: la API HTTP (mapa y plan), la validación de pedidos, la entrega de
// archivos y el trazado de líneas de combi sobre la red real.
import type { AddressInfo } from "node:net";
import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Mapa, PedidoPlan, RespuestaPlan } from "../src/compartido/api.ts";
import { clasificarLluvia, proximaHora } from "../src/servidor/clima.ts";
import { trazarLinea } from "../src/servidor/lineas.ts";
import { traficoEstimado } from "../src/servidor/trafico.ts";
import { crearServicio, responderPlan, type Servicio } from "../src/servidor/planificador.ts";
import { crearServidor } from "../src/servidor/servidor.ts";
import { CENTRO, UPLA, redDelSector } from "./ayuda.ts";

const PEDIDO: PedidoPlan = { origen: CENTRO, destino: UPLA, entrada: "07:00", modo: "taxi", perfil: "equilibrada", lluvia: "sin" };

let servicio: Servicio;
let servidor: http.Server;
let base: string;

beforeAll(async () => {
  servicio = crearServicio(redDelSector(), new Map());
  servidor = crearServidor(servicio, ":memory:");
  await new Promise<void>((listo) => servidor.listen(0, "127.0.0.1", listo));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((listo) => servidor.close(() => listo())));

const planificar = async (cuerpo: unknown): Promise<{ estado: number; r: RespuestaPlan }> => {
  const res = await fetch(`${base}/api/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
  return { estado: res.status, r: (await res.json()) as RespuestaPlan };
};

const exigirOk = (r: RespuestaPlan): Extract<RespuestaPlan, { ok: true }> => {
  if (!r.ok) throw new Error(`se esperaba un plan y llegó: ${r.mensaje}`);
  return r;
};

describe("GET /api/mapa", () => {
  it("entrega toda la red, los destinos y la atribución de OpenStreetMap", async () => {
    const res = await fetch(`${base}/api/mapa`);
    expect(res.status).toBe(200);
    const mapa = (await res.json()) as Mapa;
    const red = redDelSector().red;
    expect(mapa.tramos).toHaveLength(red.tramos.length);
    expect(mapa.tramos.every((t, i) => t.id === i && t.puntos.length >= 4 && t.puntos.length % 2 === 0)).toBe(true);
    expect(mapa.destinos).toContain(UPLA);
    expect(new Set(mapa.destinos).size).toBe(mapa.destinos.length);
    expect(mapa.lineas).toEqual([]);
    expect(mapa.atribucion).toMatch(/OpenStreetMap/);
    const { latMin, latMax, lonMin, lonMax } = mapa.limites;
    expect(red.nodos.every(([lat, lon]) => lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax)).toBe(true);
  });
});

describe("POST /api/plan", () => {
  it("taxi del centro a la UPLA: la salida deja llegar antes de la entrada", async () => {
    const { estado, r } = await planificar(PEDIDO);
    expect(estado).toBe(200);
    const plan = exigirOk(r);
    const v = plan.recomendada;
    expect(v.salida < "07:00").toBe(true);
    expect(v.llegadaEstimada <= "07:00").toBe(true);
    expect(v.tramosVehiculo.length).toBeGreaterThan(0);
    const m = v.minutos;
    expect(m.pieInicio + m.transbordo + m.vehiculo + m.pieFinal).toBeCloseTo(m.total, 0);
    expect(plan.margen).toBe(1.15);
    expect(plan.perfiles.map((p) => p.perfil)).toEqual(["rapida", "segura", "accesible"]);
    expect(plan.aviso).toBeNull();
  });

  it("cerrar las calles de la ruta obliga a otra ruta que no las usa", async () => {
    const primera = exigirOk((await planificar(PEDIDO)).r);
    const cerrados = primera.recomendada.tramosVehiculo;
    const segunda = exigirOk((await planificar({ ...PEDIDO, cerrados })).r);
    expect(segunda.recomendada.tramosVehiculo.some((t) => cerrados.includes(t))).toBe(false);
    expect(segunda.recomendada.minutos.total).toBeGreaterThanOrEqual(primera.recomendada.minutos.total);
  });

  it("lluvia intensa con calles cerradas: avisa salir antes y explica las dos causas", async () => {
    const habitual = exigirOk((await planificar(PEDIDO)).r);
    const cerrados = habitual.recomendada.tramosVehiculo;
    const plan = exigirOk((await planificar({ ...PEDIDO, cerrados, lluvia: "intensa" })).r);
    expect(plan.habitual?.salida).toBe(habitual.recomendada.salida);
    expect(plan.aviso).not.toBeNull();
    expect(plan.aviso!.minutosAntes).toBeGreaterThanOrEqual(5);
    expect(plan.aviso!.causas).toEqual(["lluvia intensa", "calle cerrada en la ruta habitual"]);
    expect(plan.recomendada.salida < habitual.recomendada.salida).toBe(true);
  });

  it("a pie: el perfil seguro expone menos al riesgo que el rápido, a cambio de minutos", async () => {
    const plan = exigirOk((await planificar({ ...PEDIDO, modo: "pie" })).r);
    const rapida = plan.perfiles.find((p) => p.perfil === "rapida")!;
    const segura = plan.perfiles.find((p) => p.perfil === "segura")!;
    expect(segura.riesgo).toBeLessThanOrEqual(rapida.riesgo);
    expect(segura.minutos).toBeGreaterThanOrEqual(rapida.minutos);
  });

  it("si el viaje no cabe en la ventana de 2 horas, responde que no hay ruta (200, sin lanzar)", async () => {
    // Una caminata de más de una hora con margen q = 3 necesita más de 2 horas de anticipación.
    const { estado, r } = await planificar({ ...PEDIDO, modo: "pie", margen: 3 });
    expect(estado).toBe(200);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toMatch(/^No hay ruta/);
  });
});

describe("validación de pedidos", () => {
  const casos: [string, unknown, RegExp][] = [
    ["JSON roto", "{origen:", /JSON válido/],
    ["sin origen", { ...PEDIDO, origen: undefined }, /origen/],
    ["origen fuera del área", { ...PEDIDO, origen: { lat: -12.5, lon: -75.2 } }, /fuera del área/],
    ["destino desconocido", { ...PEDIDO, destino: "Otra" }, /destino/],
    ["hora mal escrita", { ...PEDIDO, entrada: "7:00" }, /hh:mm/],
    ["hora imposible", { ...PEDIDO, entrada: "25:00" }, /hh:mm/],
    ["modo desconocido", { ...PEDIDO, modo: "moto" }, /Modo/],
    ["perfil desconocido", { ...PEDIDO, perfil: "x" }, /Perfil/],
    ["lluvia desconocida", { ...PEDIDO, lluvia: "nieve" }, /lluvia/],
    ["margen fuera de rango", { ...PEDIDO, margen: 9 }, /margen/],
    ["tramo inexistente", { ...PEDIDO, cerrados: [-1] }, /Tramo/],
    ["demasiados cierres", { ...PEDIDO, cerrados: Array.from({ length: 201 }, (_, i) => i) }, /hasta 200/],
    ["combi sin líneas cargadas", { ...PEDIDO, modo: "combi", linea: "A" }, /líneas de combi/],
  ];
  it.each(casos)("%s: responde 400 con un mensaje en español", async (_nombre, cuerpo, mensaje) => {
    const { estado, r } = await planificar(cuerpo);
    expect(estado).toBe(400);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.mensaje).toMatch(mensaje);
  });

  it("una ruta de la API desconocida responde 404", async () => {
    expect((await fetch(`${base}/api/otra`)).status).toBe(404);
  });

  it("la app Flutter puede usar la API desde otro origen (CORS y consulta previa)", async () => {
    const previa = await fetch(`${base}/api/plan`, { method: "OPTIONS" });
    expect(previa.status).toBe(204);
    expect(previa.headers.get("access-control-allow-methods")).toMatch(/POST/);
    expect(previa.headers.get("access-control-allow-headers")).toMatch(/Content-Type/i);
    expect((await fetch(`${base}/api/mapa`)).headers.get("access-control-allow-origin")).toBe("*");
  });

  it("no entrega archivos fuera de web/dist", async () => {
    const res = await fetch(`${base}/..%2f..%2fpackage.json`);
    expect([404, 503]).toContain(res.status);
    expect(await res.text()).not.toMatch(/devDependencies/);
  });
});

describe("líneas de combi", () => {
  const ctx = redDelSector();
  const upla = ctx.red.lugares.find((l) => l.nombre === UPLA)!;
  const lineaDePrueba = {
    nombre: "Línea de prueba",
    frecuencia: 6,
    puntosDePaso: [CENTRO, { lat: upla.lat, lon: upla.lon }],
    paraderos: [CENTRO, { lat: upla.lat, lon: upla.lon }],
  };

  it("completa el recorrido con calles contiguas en el sentido permitido", () => {
    const linea = trazarLinea(ctx, lineaDePrueba);
    const g = ctx.vehicular;
    for (let i = 1; i < linea.recorrido.length; i++) {
      const u = linea.recorrido[i - 1]!;
      const v = linea.recorrido[i]!;
      const vecinos = Array.from(g.vecino.subarray(g.inicio[u]!, g.inicio[u + 1]!));
      expect(vecinos).toContain(v);
    }
    expect(linea.paraderos[0]).toBeLessThan(linea.paraderos[1]!);
  });

  it("rechaza líneas mal descritas", () => {
    expect(() => trazarLinea(ctx, { ...lineaDePrueba, puntosDePaso: [CENTRO] })).toThrow(/dos puntos de paso/);
    expect(() => trazarLinea(ctx, { ...lineaDePrueba, frecuencia: 0 })).toThrow(/frecuencia/);
  });

  it("con una línea cargada, la combi se ofrece y el plan incluye la espera", () => {
    const conLinea = crearServicio(ctx, new Map([[lineaDePrueba.nombre, trazarLinea(ctx, lineaDePrueba)]]));
    const plan = exigirOk(responderPlan(conLinea, { ...PEDIDO, modo: "combi", linea: lineaDePrueba.nombre }));
    expect(plan.recomendada.minutos.transbordo).toBeGreaterThanOrEqual(3); // espera = frecuencia / 2
    expect(plan.recomendada.tramosVehiculo.length).toBeGreaterThan(0);
  });
});

describe("clima automático (Open-Meteo)", () => {
  it("clasifica la intensidad de lluvia en los tres niveles del modelo", () => {
    expect(clasificarLluvia(0)).toBe("sin");
    expect(clasificarLluvia(0.19)).toBe("sin");
    expect(clasificarLluvia(0.2)).toBe("ligera");
    expect(clasificarLluvia(2.49)).toBe("ligera");
    expect(clasificarLluvia(2.5)).toBe("intensa");
  });

  it("busca el pronóstico de la próxima vez que llega la hora de entrada, en hora de Lima", () => {
    // 2026-12-07 05:00 en Lima = 10:00 UTC
    const ahora = new Date("2026-12-07T10:00:00Z");
    expect(proximaHora("07:00", ahora)).toBe("2026-12-07T07:00");
    expect(proximaHora("07:45", ahora)).toBe("2026-12-07T07:00");
    expect(proximaHora("04:30", ahora)).toBe("2026-12-08T04:00"); // ya pasó: mañana
  });

  it("una hora mal escrita responde 400 sin consultar el clima", async () => {
    const res = await fetch(`${base}/api/clima?hora=7am`);
    expect(res.status).toBe(400);
  });
});

describe("tráfico estimado por el modelo", () => {
  it("en hora punta las avenidas van 1,6 veces más lento y las calles locales 1,25", () => {
    const r = traficoEstimado("06:40", "sin");
    expect(r).toEqual({ ok: true, hora: "06:40", horaPunta: true, franja: "06:30–08:15", factores: { principal: 1.6, local: 1.25 } });
  });

  it("fuera de hora punta hay flujo libre, salvo lo que añade la lluvia", () => {
    const r = traficoEstimado("10:00", "intensa");
    expect(r.ok && r.horaPunta).toBe(false);
    expect(r.ok && r.factores).toEqual({ principal: 1.3, local: 1.3 });
  });

  it("la API valida la hora y la lluvia", async () => {
    expect((await fetch(`${base}/api/trafico?hora=06:40&lluvia=sin`)).status).toBe(200);
    expect((await fetch(`${base}/api/trafico?hora=6:40`)).status).toBe(400);
    expect((await fetch(`${base}/api/trafico?hora=06:40&lluvia=nieve`)).status).toBe(400);
  });
});
