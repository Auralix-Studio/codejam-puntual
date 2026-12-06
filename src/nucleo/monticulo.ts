// Montículo binario de mínimos (cola de prioridad) para Dijkstra.
// Responsable: Alessandro Villogas (dijkstra).
//
// Guarda pares (prioridad, nodo) en dos arreglos paralelos. El padre de la posición i está en
// (i - 1) >> 1 y sus hijos en 2i + 1 y 2i + 2. Insertar y extraer el mínimo cuestan O(log n).
// No tiene "disminuir clave": Dijkstra inserta otra vez el nodo y descarta las entradas viejas.

export class MonticuloMin {
  private prioridades: Float64Array;
  private nodos: Int32Array;
  private tamano = 0;

  constructor(capacidadInicial = 1024) {
    this.prioridades = new Float64Array(capacidadInicial);
    this.nodos = new Int32Array(capacidadInicial);
  }

  get vacio(): boolean {
    return this.tamano === 0;
  }

  get cantidad(): number {
    return this.tamano;
  }

  insertar(prioridad: number, nodo: number): void {
    if (this.tamano === this.prioridades.length) this.crecer();
    let i = this.tamano++;
    // Subir: mientras el padre tenga mayor prioridad, bajarlo a la posición i.
    while (i > 0) {
      const padre = (i - 1) >> 1;
      if (this.prioridades[padre]! <= prioridad) break;
      this.prioridades[i] = this.prioridades[padre]!;
      this.nodos[i] = this.nodos[padre]!;
      i = padre;
    }
    this.prioridades[i] = prioridad;
    this.nodos[i] = nodo;
  }

  /** Devuelve la prioridad mínima sin quitarla. */
  verMinimo(): number {
    if (this.tamano === 0) throw new Error("El montículo está vacío");
    return this.prioridades[0]!;
  }

  /** Quita el par de menor prioridad y devuelve [prioridad, nodo]. */
  extraerMinimo(): [prioridad: number, nodo: number] {
    if (this.tamano === 0) throw new Error("El montículo está vacío");
    const resultado: [number, number] = [this.prioridades[0]!, this.nodos[0]!];
    const ultimo = --this.tamano;
    if (ultimo > 0) this.hundir(this.prioridades[ultimo]!, this.nodos[ultimo]!);
    return resultado;
  }

  /** Coloca el par (prioridad, nodo) en la raíz y lo baja hasta su lugar. */
  private hundir(prioridad: number, nodo: number): void {
    let i = 0;
    const mitad = this.tamano >> 1;
    while (i < mitad) {
      let hijo = 2 * i + 1;
      const derecho = hijo + 1;
      if (derecho < this.tamano && this.prioridades[derecho]! < this.prioridades[hijo]!) hijo = derecho;
      if (this.prioridades[hijo]! >= prioridad) break;
      this.prioridades[i] = this.prioridades[hijo]!;
      this.nodos[i] = this.nodos[hijo]!;
      i = hijo;
    }
    this.prioridades[i] = prioridad;
    this.nodos[i] = nodo;
  }

  private crecer(): void {
    const prioridades = new Float64Array(this.prioridades.length * 2);
    const nodos = new Int32Array(this.nodos.length * 2);
    prioridades.set(this.prioridades);
    nodos.set(this.nodos);
    this.prioridades = prioridades;
    this.nodos = nodos;
  }
}
