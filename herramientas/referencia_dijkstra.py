# Implementación de REFERENCIA de Dijkstra (heapq de Python) para validar el núcleo en TypeScript.
# No forma parte del producto: solo compara distancias.
# Ejecutar desde la raíz, después de `npm run medir`:
#   python herramientas/referencia_dijkstra.py
import heapq
import json
import math
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
red = json.loads((RAIZ / "datos" / "red.json").read_text(encoding="utf-8"))
calculado = json.loads((RAIZ / "herramientas" / "distancias_ts.json").read_text(encoding="utf-8"))

# Grafo vehicular: respeta el sentido de las calles; el peso es la longitud en metros.
adyacencia = [[] for _ in red["nodos"]]
for t in red["tramos"]:
    if not t["veh"]:
        continue
    adyacencia[t["u"]].append((t["v"], t["largo"]))
    if t["sentido"] == "ambos":
        adyacencia[t["v"]].append((t["u"], t["largo"]))


def dijkstra(origen):
    distancia = [math.inf] * len(adyacencia)
    distancia[origen] = 0.0
    cola = [(0.0, origen)]
    while cola:
        d, u = heapq.heappop(cola)
        if d > distancia[u]:
            continue
        for v, w in adyacencia[u]:
            if d + w < distancia[v]:
                distancia[v] = d + w
                heapq.heappush(cola, (d + w, v))
    return distancia


todo_igual = True
for busqueda in calculado:
    referencia = dijkstra(busqueda["origen"])
    alcanzados = sum(1 for d in referencia if d != math.inf)
    diferencia = 0.0
    for ts, py in zip(busqueda["distancias"], referencia):
        if (ts is None) != (py == math.inf):
            todo_igual = False
        elif ts is not None:
            diferencia = max(diferencia, abs(ts - py))
    todo_igual = todo_igual and diferencia < 1e-6
    print(f"origen {busqueda['origen']}: {alcanzados} nodos alcanzados, diferencia máxima {diferencia:.2e} m")
print("Coinciden con la referencia" if todo_igual else "NO coinciden con la referencia")
