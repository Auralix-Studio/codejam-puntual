// Casos A4, A5, A6, L1, S1 y S2 del plan de pruebas (Tabla IX del informe).
import { describe, expect, it } from "vitest";
import { prepararRed, puntosDeBajada, ubicar, ubicarLugar, ubicarPeatonal } from "../src/nucleo/contexto.ts";
import { calcularPesos } from "../src/nucleo/costos.ts";
import { MINUTOS_BAJAR_TAXI } from "../src/nucleo/parametros.ts";
import { mejorViaje, type Linea } from "../src/nucleo/transbordo.ts";
import { CENTRO, UPLA, condiciones, redDelSector, redPequena } from "./ayuda.ts";

// Red de A4 y A5: el origen 0 llega por una avenida al punto 1; el destino es el nodo 3.
// Entre 1 y 3 hay un pasaje peatonal corto (150 m).
const redConBajada = (vehiculoDe1a3: "rodeo" | "directo") =>
  prepararRed(
    redPequena(4, [
      { u: 0, v: 1, largo: 1000, tipo: "primary" },
      { u: 1, v: 3, largo: 150, tipo: "footway", veh: false },
      ...(vehiculoDe1a3 === "rodeo"
        ? // Para llegar en vehículo a la puerta hay que dar la vuelta: 1 → 2 → 3, 2 km por calles locales.
          [{ u: 1, v: 2, largo: 1000 }, { u: 2, v: 3, largo: 1000 }]
        : // La calle va directo a la puerta.
          [{ u: 1, v: 3, largo: 150 }]),
    ])
  );

describe("A4. Centro congestionado", () => {
  it("baja antes y camina si el total es menor", () => {
    const ctx = redConBajada("rodeo");
    const viaje = mejorViaje(ctx, { origen: 0, destino: 3, candidatos: [1], condiciones: condiciones({ minuto: 7 * 60 }) });
    expect(viaje?.bajada).toBe(1);
    expect(viaje?.directo).toBe(false);
    // 150 m a pie a 80 m/min = 1,875 min.
    expect(viaje?.minutos.pieFinal).toBeCloseTo(1.875, 6);
  });
});

describe("A5. Sin congestión", () => {
  it("mantiene el viaje directo hasta la puerta", () => {
    const ctx = redConBajada("directo");
    const viaje = mejorViaje(ctx, { origen: 0, destino: 3, candidatos: [1], condiciones: condiciones() });
    expect(viaje?.bajada).toBe(3);
    expect(viaje?.directo).toBe(true);
    expect(viaje?.minutos.transbordo).toBe(MINUTOS_BAJAR_TAXI);
  });
});

describe("A6. Cerrar un tramo de la ruta", () => {
  it("en la red real no lo usa y la ruta no es más corta", () => {
    const ctx = redDelSector();
    const consulta = {
      origen: ubicar(ctx, CENTRO.lat, CENTRO.lon),
      destino: ubicarLugar(ctx, UPLA),
      condiciones: condiciones({ minuto: 7 * 60 }),
    };
    const antes = mejorViaje(ctx, consulta)!;
    const cerrado = antes.tramosVehiculo[Math.floor(antes.tramosVehiculo.length / 2)]!;
    const despues = mejorViaje(ctx, { ...consulta, cerrados: new Set([cerrado]) })!;
    expect(despues.tramosVehiculo).not.toContain(cerrado);
    expect(despues.costo).toBeGreaterThanOrEqual(antes.costo);
  });
});

describe("L1. Combi con paraderos", () => {
  // Línea por la avenida 0 → 1 → 2 → 3 → 4; paraderos en 0, 2 y 4. El destino es el nodo 5,
  // a 100 m a pie del nodo 3, que NO es paradero.
  const red = redPequena(6, [
    { u: 0, v: 1, largo: 500, tipo: "primary" },
    { u: 1, v: 2, largo: 500, tipo: "primary" },
    { u: 2, v: 3, largo: 500, tipo: "primary" },
    { u: 3, v: 4, largo: 500, tipo: "primary" },
    { u: 3, v: 5, largo: 100, tipo: "footway", veh: false },
    { u: 4, v: 5, largo: 400, tipo: "footway", veh: false },
  ]);
  const ctx = prepararRed(red);
  const linea: Linea = { nombre: "Línea de prueba", recorrido: [0, 1, 2, 3, 4], paraderos: [0, 2, 4], frecuencia: 6 };

  it("solo baja en paraderos de su línea", () => {
    const viaje = mejorViaje(ctx, { origen: 0, destino: 5, linea, condiciones: condiciones({ modo: "combi" }) })!;
    expect([0, 2, 4]).toContain(viaje.bajada);
    expect(viaje.bajada).not.toBe(3);
    expect(viaje.subida).toBe(0);
    expect(viaje.minutos.transbordo).toBe(3); // espera f/2
  });

  it("aplica el factor de modo de la combi (1,25)", () => {
    const viaje = mejorViaje(ctx, { origen: 0, destino: 5, linea, condiciones: condiciones({ modo: "combi" }) })!;
    // Avenida a 35 km/h = 583,3 m/min; cada tramo de 500 m tarda 0,857 min × 1,25.
    const porTramo = (500 / ((35 * 1000) / 60)) * 1.25;
    expect(viaje.minutos.vehiculo).toBeCloseTo(porTramo * viaje.tramosVehiculo.length, 6);
  });

  it("no pasa por un tramo cerrado de su recorrido", () => {
    const viaje = mejorViaje(ctx, {
      origen: 0,
      destino: 5,
      linea,
      cerrados: new Set([0]),
      condiciones: condiciones({ modo: "combi" }),
    });
    // Cerrado el primer tramo, desde el paradero 0 no se puede viajar; subir más adelante sí.
    expect(viaje?.subida).not.toBe(0);
  });
});

describe("S1. Peso de la seguridad λ de 0 a 1", () => {
  it("en la red real el riesgo no sube y el tiempo no baja", () => {
    const ctx = redDelSector();
    const consulta = {
      origen: ubicarPeatonal(ctx, CENTRO.lat, CENTRO.lon),
      destino: ubicarLugar(ctx, UPLA),
    };
    const perfiles = ["rapida", "equilibrada", "segura"] as const;
    const viajes = perfiles.map((perfil) => mejorViaje(ctx, { ...consulta, condiciones: condiciones({ modo: "pie", perfil }) })!);
    for (let k = 1; k < viajes.length; k++) {
      expect(viajes[k]!.riesgo).toBeLessThanOrEqual(viajes[k - 1]!.riesgo + 1e-9);
      expect(viajes[k]!.minutos.total).toBeGreaterThanOrEqual(viajes[k - 1]!.minutos.total - 1e-9);
    }
  });
});

describe("S2. Perfil accesible", () => {
  // De 0 a 2: escalera directa de 60 m o rampa de 2 × 150 m.
  const ctx = prepararRed(
    redPequena(3, [
      { u: 0, v: 2, largo: 60, tipo: "steps", veh: false, escaleras: true },
      { u: 0, v: 1, largo: 150, tipo: "footway", veh: false },
      { u: 1, v: 2, largo: 150, tipo: "footway", veh: false },
    ])
  );

  it("el perfil rápido usa la escalera", () => {
    const viaje = mejorViaje(ctx, { origen: 0, destino: 2, condiciones: condiciones({ modo: "pie" }) })!;
    expect(viaje.tramosPieFinal).toEqual([0]);
  });

  it("el perfil accesible evita la escalera si hay alternativa", () => {
    const viaje = mejorViaje(ctx, { origen: 0, destino: 2, condiciones: condiciones({ modo: "pie", perfil: "accesible" }) })!;
    expect(viaje.tramosPieFinal).not.toContain(0);
  });
});

describe("Viaje en taxi por la red real", () => {
  it("compara los paraderos y estacionamientos con el viaje directo", () => {
    const ctx = redDelSector();
    const destino = ubicarLugar(ctx, UPLA);
    const candidatos = puntosDeBajada(ctx, ["paradero", "estacionamiento"]);
    const c = condiciones({ minuto: 7 * 60 });
    const viaje = mejorViaje(ctx, { origen: ubicar(ctx, CENTRO.lat, CENTRO.lon), destino, candidatos, condiciones: c })!;
    expect(viaje.minutos.total).toBeGreaterThan(0);
    // El tiempo total es la suma de sus partes.
    const m = viaje.minutos;
    expect(m.total).toBeCloseTo(m.pieInicio + m.transbordo + m.vehiculo + m.pieFinal, 9);
    // El tiempo reportado coincide con los tramos recorridos.
    const pesos = calcularPesos(ctx.red, c, ctx.avenida);
    const vehiculo = viaje.tramosVehiculo.reduce((s, e) => s + pesos.tiempoVeh[e]!, 0);
    expect(m.vehiculo).toBeCloseTo(vehiculo, 9);
  });
});
