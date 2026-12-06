// Construcción de los grafos vehicular y peatonal a partir de la red.
// Responsable: Alessandro Villogas (grafo).
//
// Un grafo se guarda como lista de adyacencia compacta (formato CSR): los arcos que salen del
// nodo u están en las posiciones inicio[u] .. inicio[u + 1] - 1 de los arreglos `vecino` y `tramo`.
// Así el recorrido es rápido y la memoria es pequeña aunque la red tenga miles de nodos.
// Cada arco recuerda el tramo de la red al que pertenece, para buscar su peso o saber si está cerrado.
import type { Red } from "./red.ts";

export type Grafo = {
  /** Número de nodos (los mismos ids de nodo que la red). */
  n: number;
  /** inicio[u] es la primera posición de los arcos de u; tiene n + 1 elementos. */
  inicio: Int32Array;
  /** Nodo al que llega cada arco. */
  vecino: Int32Array;
  /** Tramo de la red al que pertenece cada arco. */
  tramo: Int32Array;
};

export type Arco = { u: number; v: number; tramo: number };

/** Arma la lista de adyacencia compacta a partir de una lista de arcos dirigidos. */
export const construirGrafo = (n: number, arcos: readonly Arco[]): Grafo => {
  const inicio = new Int32Array(n + 1);
  for (const arco of arcos) inicio[arco.u + 1]!++;
  for (let u = 0; u < n; u++) inicio[u + 1]! += inicio[u]!;

  const vecino = new Int32Array(arcos.length);
  const tramo = new Int32Array(arcos.length);
  const siguiente = inicio.slice(0, n);
  for (const arco of arcos) {
    const posicion = siguiente[arco.u]!++;
    vecino[posicion] = arco.v;
    tramo[posicion] = arco.tramo;
  }
  return { n, inicio, vecino, tramo };
};

/** Grafo de vehículos: respeta el sentido de las calles ("ida" solo va de u a v). */
export const grafoVehicular = (red: Red): Grafo => {
  const arcos: Arco[] = [];
  for (const t of red.tramos) {
    if (!t.veh) continue;
    arcos.push({ u: t.u, v: t.v, tramo: t.id });
    if (t.sentido === "ambos") arcos.push({ u: t.v, v: t.u, tramo: t.id });
  }
  return construirGrafo(red.nodos.length, arcos);
};

/** Grafo de peatones: se camina en ambos sentidos por cualquier tramo peatonal. */
export const grafoPeatonal = (red: Red): Grafo => {
  const arcos: Arco[] = [];
  for (const t of red.tramos) {
    if (!t.pie) continue;
    arcos.push({ u: t.u, v: t.v, tramo: t.id }, { u: t.v, v: t.u, tramo: t.id });
  }
  return construirGrafo(red.nodos.length, arcos);
};

/** Invierte cada arco: u -> v pasa a ser v -> u. Sirve para buscar "hacia" un destino. */
export const invertir = (g: Grafo): Grafo => {
  const arcos: Arco[] = [];
  for (let u = 0; u < g.n; u++) {
    for (let i = g.inicio[u]!; i < g.inicio[u + 1]!; i++) {
      arcos.push({ u: g.vecino[i]!, v: u, tramo: g.tramo[i]! });
    }
  }
  return construirGrafo(g.n, arcos);
};

/** Cantidad de arcos que salen del nodo u. */
export const grado = (g: Grafo, u: number): number => g.inicio[u + 1]! - g.inicio[u]!;

/**
 * Componente fuertemente conexa más grande (algoritmo de Kosaraju-Sharir).
 * Dentro de ella se puede ir de cualquier nodo a cualquier otro respetando el sentido de las calles,
 * así que un usuario ubicado ahí nunca queda en una calle sin salida.
 * Devuelve un arreglo donde 1 marca los nodos de esa componente.
 *
 * Paso 1: recorrido en profundidad sobre el grafo, guardando cada nodo al terminarlo.
 * Paso 2: recorrido sobre el grafo invertido en el orden inverso de terminación;
 *         cada árbol de este segundo recorrido es una componente fuertemente conexa.
 * Los recorridos son iterativos (con pila propia) para no desbordar la pila con redes grandes.
 */
export const componenteFuerteMayor = (g: Grafo): Uint8Array => {
  const visitado = new Uint8Array(g.n);
  const orden: number[] = [];
  const pila = new Int32Array(g.n);
  const posicionEnArcos = new Int32Array(g.n);

  for (let raiz = 0; raiz < g.n; raiz++) {
    if (visitado[raiz] || grado(g, raiz) === 0) continue;
    let tope = 0;
    pila[tope++] = raiz;
    visitado[raiz] = 1;
    posicionEnArcos[raiz] = g.inicio[raiz]!;
    while (tope > 0) {
      const u = pila[tope - 1]!;
      if (posicionEnArcos[u]! < g.inicio[u + 1]!) {
        const v = g.vecino[posicionEnArcos[u]!++]!;
        if (!visitado[v]) {
          visitado[v] = 1;
          posicionEnArcos[v] = g.inicio[v]!;
          pila[tope++] = v;
        }
      } else {
        orden.push(u);
        tope--;
      }
    }
  }

  const inverso = invertir(g);
  const componente = new Int32Array(g.n).fill(-1);
  const tamanos: number[] = [];
  for (let k = orden.length - 1; k >= 0; k--) {
    const raiz = orden[k]!;
    if (componente[raiz] !== -1) continue;
    const id = tamanos.length;
    let tamano = 0;
    let tope = 0;
    pila[tope++] = raiz;
    componente[raiz] = id;
    while (tope > 0) {
      const u = pila[--tope]!;
      tamano++;
      for (let i = inverso.inicio[u]!; i < inverso.inicio[u + 1]!; i++) {
        const v = inverso.vecino[i]!;
        if (componente[v] === -1) {
          componente[v] = id;
          pila[tope++] = v;
        }
      }
    }
    tamanos.push(tamano);
  }

  const mayor = tamanos.indexOf(Math.max(...tamanos));
  const marca = new Uint8Array(g.n);
  for (let u = 0; u < g.n; u++) if (componente[u] === mayor) marca[u] = 1;
  return marca;
};

const RADIO_TIERRA_M = 6_371_000;

/** Distancia en metros entre dos coordenadas (aproximación equirrectangular, precisa a escala de ciudad). */
export const distanciaMetros = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * RADIO_TIERRA_M;
};

/**
 * Nodo de la red más cercano a una coordenada, entre los que cumplen `permitido`.
 * Se usa para ubicar en el grafo una zona de origen, un lugar o un paradero.
 */
export const nodoMasCercano = (
  red: Red,
  lat: number,
  lon: number,
  permitido: (nodo: number) => boolean = () => true
): number => {
  let mejor = -1;
  let mejorDistancia = Infinity;
  red.nodos.forEach(([latNodo, lonNodo], nodo) => {
    if (!permitido(nodo)) return;
    const d = distanciaMetros(lat, lon, latNodo, lonNodo);
    if (d < mejorDistancia) {
      mejorDistancia = d;
      mejor = nodo;
    }
  });
  if (mejor === -1) throw new Error("No hay ningún nodo permitido para ubicar la coordenada");
  return mejor;
};
