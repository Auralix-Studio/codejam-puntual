// Algoritmo de Dijkstra con varios orígenes (Algoritmo 1 del informe).
// Responsable: Alessandro Villogas (dijkstra).
//
// Cada origen empieza con su propio costo inicial. Equivale a agregar un nodo virtual unido a todos
// los orígenes con esos costos: así, una sola búsqueda en el grafo invertido da, para cada nodo,
// el mejor costo hasta el destino pasando por el mejor punto de bajada (capa Campus).
// Requisito: todos los pesos son no negativos (en Puntual, cada tramo cuesta al menos 0,01 min).
import type { Grafo } from "./grafo.ts";
import { MonticuloMin } from "./monticulo.ts";

export type ResultadoDijkstra = {
  /** Menor costo para llegar a cada nodo; Infinity si no se alcanza. */
  costo: Float64Array;
  /** Nodo anterior en el mejor camino; -1 en los orígenes y en los nodos no alcanzados. */
  previo: Int32Array;
  /** Tramo usado para llegar a cada nodo; -1 si no aplica. */
  tramoPrevio: Int32Array;
  /** Origen del que viene el mejor camino de cada nodo; -1 si no se alcanza. */
  origen: Int32Array;
};

export type OpcionesDijkstra = {
  /** Tramos que no se pueden usar (calles cerradas). */
  cerrados?: ReadonlySet<number>;
  /** Si se indica, la búsqueda se detiene al fijar este nodo (no hace falta explorar el resto). */
  destino?: number;
};

/**
 * @param g          grafo a recorrer
 * @param origenes   pares [nodo, costo inicial]; un viaje normal usa [[origen, 0]]
 * @param peso       costo de cada tramo de la red, indexado por id de tramo (ec. 2)
 */
export const dijkstra = (
  g: Grafo,
  origenes: ReadonlyArray<readonly [nodo: number, costoInicial: number]>,
  peso: Float64Array,
  opciones: OpcionesDijkstra = {}
): ResultadoDijkstra => {
  const { cerrados, destino } = opciones;
  const costo = new Float64Array(g.n).fill(Infinity);
  const previo = new Int32Array(g.n).fill(-1);
  const tramoPrevio = new Int32Array(g.n).fill(-1);
  const origen = new Int32Array(g.n).fill(-1);
  const cola = new MonticuloMin();

  for (const [nodo, inicial] of origenes) {
    if (inicial < 0) throw new Error("Dijkstra requiere costos no negativos");
    if (inicial < costo[nodo]!) {
      costo[nodo] = inicial;
      origen[nodo] = nodo;
      cola.insertar(inicial, nodo);
    }
  }

  while (!cola.vacio) {
    const [d, u] = cola.extraerMinimo();
    if (d > costo[u]!) continue; // entrada vieja: ya se encontró un camino mejor a u
    if (u === destino) break;
    for (let i = g.inicio[u]!; i < g.inicio[u + 1]!; i++) {
      const tramo = g.tramo[i]!;
      if (cerrados?.has(tramo)) continue;
      const v = g.vecino[i]!;
      const nuevo = d + peso[tramo]!;
      if (nuevo < costo[v]!) {
        costo[v] = nuevo;
        previo[v] = u;
        tramoPrevio[v] = tramo;
        origen[v] = origen[u]!;
        cola.insertar(nuevo, v);
      }
    }
  }
  return { costo, previo, tramoPrevio, origen };
};

export type Camino = {
  /** Nodos desde el origen hasta el nodo pedido, en orden. */
  nodos: number[];
  /** Tramos recorridos, en orden (uno menos que nodos). */
  tramos: number[];
};

/** Reconstruye el camino hasta `hasta` siguiendo los previos. Devuelve null si no se alcanzó. */
export const reconstruirCamino = (resultado: ResultadoDijkstra, hasta: number): Camino | null => {
  if (resultado.costo[hasta] === Infinity) return null;
  const nodos = [hasta];
  const tramos: number[] = [];
  let actual = hasta;
  while (resultado.previo[actual] !== -1) {
    tramos.push(resultado.tramoPrevio[actual]!);
    actual = resultado.previo[actual]!;
    nodos.push(actual);
  }
  return { nodos: nodos.reverse(), tramos: tramos.reverse() };
};

/** Suma un valor por tramo (por ejemplo, el tiempo o el riesgo) a lo largo de una lista de tramos. */
export const sumarPorTramo = (tramos: readonly number[], valor: Float64Array): number =>
  tramos.reduce((suma, tramo) => suma + valor[tramo]!, 0);
