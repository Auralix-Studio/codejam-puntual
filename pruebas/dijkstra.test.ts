// Casos A1, A2, A3 y C4 del plan de pruebas (Tabla IX del informe), más el montículo.
import { describe, expect, it } from "vitest";
import { ubicar, ubicarLugar } from "../src/nucleo/contexto.ts";
import { calcularPesos } from "../src/nucleo/costos.ts";
import { dijkstra, reconstruirCamino } from "../src/nucleo/dijkstra.ts";
import { componenteFuerteMayor, construirGrafo, invertir, type Arco, type Grafo } from "../src/nucleo/grafo.ts";
import { MonticuloMin } from "../src/nucleo/monticulo.ts";
import { CENTRO, UPLA, condiciones, redDelSector } from "./ayuda.ts";

/** Generador pseudoaleatorio con semilla, para que las pruebas den siempre lo mismo. */
const azar = (semilla: number) => () => {
  semilla = (semilla * 1103515245 + 12345) % 2147483648;
  return semilla / 2147483648;
};

/** Referencia independiente: Bellman-Ford con cola (SPFA). No usa montículo ni el código de Dijkstra. */
const referencia = (g: Grafo, origen: number, peso: Float64Array, cerrados?: ReadonlySet<number>): Float64Array => {
  const costo = new Float64Array(g.n).fill(Infinity);
  const enCola = new Uint8Array(g.n);
  const cola = [origen];
  costo[origen] = 0;
  enCola[origen] = 1;
  while (cola.length > 0) {
    const u = cola.shift()!;
    enCola[u] = 0;
    for (let i = g.inicio[u]!; i < g.inicio[u + 1]!; i++) {
      const tramo = g.tramo[i]!;
      if (cerrados?.has(tramo)) continue;
      const v = g.vecino[i]!;
      if (costo[u]! + peso[tramo]! < costo[v]!) {
        costo[v] = costo[u]! + peso[tramo]!;
        if (!enCola[v]) {
          enCola[v] = 1;
          cola.push(v);
        }
      }
    }
  }
  return costo;
};

describe("MonticuloMin", () => {
  it("extrae los valores en orden creciente", () => {
    const siguiente = azar(7);
    const monticulo = new MonticuloMin(2); // capacidad pequeña para probar que crece
    const valores = Array.from({ length: 500 }, () => Math.floor(siguiente() * 1000));
    valores.forEach((v, i) => monticulo.insertar(v, i));
    const extraidos: number[] = [];
    while (!monticulo.vacio) extraidos.push(monticulo.extraerMinimo()[0]);
    expect(extraidos).toEqual([...valores].sort((a, b) => a - b));
  });
});

describe("A1. Grafo de 6 nodos resuelto a mano", () => {
  // Calles de doble sentido: 0-1 (7), 0-2 (9), 0-5 (14), 1-2 (10), 1-3 (15), 2-3 (11), 2-5 (2), 3-4 (6), 4-5 (9).
  const calles: Array<[number, number, number]> = [
    [0, 1, 7], [0, 2, 9], [0, 5, 14], [1, 2, 10], [1, 3, 15], [2, 3, 11], [2, 5, 2], [3, 4, 6], [4, 5, 9],
  ];
  const arcos: Arco[] = calles.flatMap(([u, v], tramo) => [{ u, v, tramo }, { u: v, v: u, tramo }]);
  const g = construirGrafo(6, arcos);
  const peso = Float64Array.from(calles.map(([, , w]) => w));

  it("da los costos calculados a mano", () => {
    const { costo } = dijkstra(g, [[0, 0]], peso);
    expect([...costo]).toEqual([0, 7, 9, 20, 20, 11]);
  });

  it("da la misma ruta que a mano: 0 → 2 → 5 → 4", () => {
    const camino = reconstruirCamino(dijkstra(g, [[0, 0]], peso), 4);
    expect(camino?.nodos).toEqual([0, 2, 5, 4]);
  });

  it("con varios orígenes equivale a un nodo virtual unido a todos", () => {
    const { costo, origen } = dijkstra(g, [[0, 0], [4, 1]], peso);
    expect([...costo]).toEqual([0, 7, 9, 7, 1, 10]);
    expect(origen[3]).toBe(4);
  });
});

describe("A2. Pares aleatorios frente a una implementación de referencia", () => {
  it("100 pares en un grafo aleatorio dirigido de 300 nodos", () => {
    const siguiente = azar(42);
    const arcos: Arco[] = [];
    const pesos: number[] = [];
    for (let k = 0; k < 1500; k++) {
      arcos.push({ u: Math.floor(siguiente() * 300), v: Math.floor(siguiente() * 300), tramo: k });
      pesos.push(0.01 + siguiente() * 10);
    }
    const g = construirGrafo(300, arcos);
    const peso = Float64Array.from(pesos);
    for (let par = 0; par < 100; par++) {
      const o = Math.floor(siguiente() * 300);
      const d = Math.floor(siguiente() * 300);
      const esperado = referencia(g, o, peso)[d]!;
      const obtenido = dijkstra(g, [[o, 0]], peso, { destino: d }).costo[d]!;
      if (esperado === Infinity) expect(obtenido).toBe(Infinity);
      else expect(obtenido).toBeCloseTo(esperado, 9);
    }
  });

  it("todos los nodos de la red real desde tres orígenes", () => {
    const ctx = redDelSector();
    const pesos = calcularPesos(ctx.red, condiciones({ minuto: 7 * 60 }), ctx.avenida);
    const siguiente = azar(3);
    const nodos = [...ctx.componente.keys()].filter((u) => ctx.componente[u] === 1);
    for (let k = 0; k < 3; k++) {
      const o = nodos[Math.floor(siguiente() * nodos.length)]!;
      const esperado = referencia(ctx.vehicular, o, pesos.tiempoVeh);
      const obtenido = dijkstra(ctx.vehicular, [[o, 0]], pesos.tiempoVeh).costo;
      let alcanzados = 0;
      for (let u = 0; u < ctx.vehicular.n; u++) {
        if (esperado[u] === Infinity) expect(obtenido[u]).toBe(Infinity);
        else {
          alcanzados++;
          expect(obtenido[u]).toBeCloseTo(esperado[u]!, 9);
        }
      }
      expect(alcanzados).toBeGreaterThanOrEqual(nodos.length);
    }
  });
});

describe("A3. Destino sin conexión", () => {
  it("no alcanza un nodo aislado y no inventa un camino", () => {
    const g = construirGrafo(4, [{ u: 0, v: 1, tramo: 0 }, { u: 1, v: 2, tramo: 1 }]);
    const resultado = dijkstra(g, [[0, 0]], Float64Array.from([1, 1]));
    expect(resultado.costo[3]).toBe(Infinity);
    expect(reconstruirCamino(resultado, 3)).toBeNull();
  });
});

describe("Componente fuertemente conexa (Kosaraju-Sharir)", () => {
  it("separa un ciclo de una calle sin salida", () => {
    // 0 → 1 → 2 → 0 es un ciclo; 2 → 3 es de un solo sentido y 3 no tiene salida.
    const g = construirGrafo(4, [
      { u: 0, v: 1, tramo: 0 }, { u: 1, v: 2, tramo: 1 }, { u: 2, v: 0, tramo: 2 }, { u: 2, v: 3, tramo: 3 },
    ]);
    expect([...componenteFuerteMayor(g)]).toEqual([1, 1, 1, 0]);
  });

  it("en la red real, el origen y la UPLA quedan dentro de la componente", () => {
    const ctx = redDelSector();
    expect(ctx.componente[ubicar(ctx, CENTRO.lat, CENTRO.lon)]).toBe(1);
    expect(ctx.componente[ubicarLugar(ctx, UPLA)]).toBe(1);
  });
});

describe("C4. Dijkstra inverso", () => {
  it("una búsqueda inversa con varios orígenes iguala a N búsquedas individuales", () => {
    const ctx = redDelSector();
    const pesos = calcularPesos(ctx.red, condiciones({ minuto: 7 * 60 }), ctx.avenida);
    const nodos = [...ctx.componente.keys()].filter((u) => ctx.componente[u] === 1);
    const siguiente = azar(11);
    // Puntos de bajada con un costo inicial (lo que falta para llegar al destino desde ahí).
    const puntos: Array<[number, number]> = Array.from({ length: 5 }, () => [
      nodos[Math.floor(siguiente() * nodos.length)]!,
      Math.round(siguiente() * 10),
    ]);
    const inversa = dijkstra(invertir(ctx.vehicular), puntos, pesos.tiempoVeh);

    for (let k = 0; k < 20; k++) {
      const estudiante = nodos[Math.floor(siguiente() * nodos.length)]!;
      const directa = dijkstra(ctx.vehicular, [[estudiante, 0]], pesos.tiempoVeh);
      const mejor = Math.min(...puntos.map(([p, inicial]) => directa.costo[p]! + inicial));
      expect(inversa.costo[estudiante]).toBeCloseTo(mejor, 9);
    }
  });
});
