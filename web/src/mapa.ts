// Mapa SVG de la red: dibujo, zoom y desplazamiento (mouse y dedos), y selección por toque.
// Responsable: Jhonstyn Vega (interfaz).
//
// Proyección equirectangular local en metros: x crece hacia el este y y hacia el sur, con el
// grado de longitud corregido por el coseno de la latitud media. Para un área de unos 10 km la
// deformación es despreciable y permite medir distancias de toque directamente en metros.
import type { ClaseTramo, Coordenada, Mapa } from "../../src/compartido/api.ts";

const NS = "http://www.w3.org/2000/svg";
const METROS_POR_GRADO_LAT = 110_574;
const METROS_POR_GRADO_LON_ECUADOR = 111_320;
const ANCHO_MINIMO_M = 150; // máximo acercamiento: 150 m de ancho visible
const UMBRAL_ARRASTRE_PX = 6; // menos movimiento que esto cuenta como toque
const RADIO_SELECCION_PX = 14; // distancia máxima para elegir una calle con el dedo
const MARGEN_ENCUADRE = 0.12;
const METROS_POR_PIXEL_ETIQUETAS = 4; // con menos zoom que esto, los nombres se enciman y se ocultan

type Caja = { x: number; y: number; ancho: number; alto: number };
type Punto = { x: number; y: number };

export type Toque = { coordenada: Coordenada; tramo: number | null };
export type Marcas = { origen?: Coordenada; destino?: Coordenada; nombreDestino?: string; bajada?: Coordenada; subida?: Coordenada };
export type RutaDibujo = { vehiculo: number[]; pie: number[]; habitual: number[] };
/** Capa de Campus: saturación por tramo, cruces con más exposición y un tramo resaltado. */
export type CampusDibujo = { saturacion: readonly [number, number][]; cruces: readonly Coordenada[]; resaltado: number | null };

/** Cortes de saturación (x/κ) para colorear: hasta 1 cerca del límite, hasta 1,5 saturado, más es crítico. */
const NIVELES_SATURACION = [
  { clase: "sat-media", hasta: 1 },
  { clase: "sat-alta", hasta: 1.5 },
  { clase: "sat-critica", hasta: Infinity },
] as const;

const elemento = <K extends keyof SVGElementTagNameMap>(etiqueta: K, atributos: Record<string, string> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) e.setAttribute(clave, valor);
  return e;
};

/** Distancia de p al segmento ab. */
const distanciaASegmento = (p: Punto, ax: number, ay: number, bx: number, by: number): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / largo2));
  return Math.hypot(p.x - (ax + t * dx), p.y - (ay + t * dy));
};

export class VistaMapa {
  /** Se llama cuando el usuario toca el mapa sin arrastrar. */
  alTocar: (toque: Toque) => void = () => {};

  private readonly svg: SVGSVGElement;
  private readonly latMax: number;
  private readonly lonMin: number;
  private readonly metrosPorGradoLon: number;
  private readonly completa: Caja;
  /** Coordenadas proyectadas de cada tramo: x0, y0, x1, y1, ... */
  private readonly geometria: Float64Array[];
  private vista: Caja;

  private readonly capaCampus: SVGGElement;
  private readonly capaCerradas: SVGGElement;
  private readonly capaHabitual: SVGGElement;
  private readonly capaRuta: SVGGElement;
  private readonly capaMarcas: SVGGElement;

  private readonly punteros = new Map<number, Punto>();
  private inicioToque: Punto | null = null;
  private arrastrado = false;
  private distanciaPinza = 0;
  private cajaRuta: Caja | null = null;

  constructor(svg: SVGSVGElement, mapa: Mapa) {
    this.svg = svg;
    const { latMin, latMax, lonMin, lonMax } = mapa.limites;
    this.latMax = latMax;
    this.lonMin = lonMin;
    this.metrosPorGradoLon = METROS_POR_GRADO_LON_ECUADOR * Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
    this.completa = { x: 0, y: 0, ancho: (lonMax - lonMin) * this.metrosPorGradoLon, alto: (latMax - latMin) * METROS_POR_GRADO_LAT };
    this.vista = { ...this.completa };

    this.geometria = mapa.tramos.map((t) => {
      const xy = new Float64Array(t.puntos.length);
      for (let i = 0; i < t.puntos.length; i += 2) {
        xy[i] = this.x(t.puntos[i + 1]!);
        xy[i + 1] = this.y(t.puntos[i]!);
      }
      return xy;
    });

    const capaRed = elemento("g");
    const clases: ClaseTramo[] = ["peatonal", "local", "principal"];
    for (const clase of clases) {
      const ids = mapa.tramos.filter((t) => t.clase === clase).map((t) => t.id);
      capaRed.append(elemento("path", { class: clase, d: this.trazo(ids) }));
    }

    const capaLugares = elemento("g");
    const orden = { paradero: 0, estacionamiento: 1, universidad: 2 } as const;
    for (const lugar of [...mapa.lugares].sort((a, b) => orden[a.tipo] - orden[b.tipo])) {
      const cx = this.x(lugar.lon);
      const cy = this.y(lugar.lat);
      const circulo = elemento("circle", { class: lugar.tipo, cx: cx.toFixed(1), cy: cy.toFixed(1) });
      const titulo = elemento("title");
      titulo.textContent = lugar.nombre || lugar.tipo;
      circulo.append(titulo);
      capaLugares.append(circulo);
      if (lugar.tipo === "universidad" && lugar.nombre) {
        const texto = elemento("text", { class: "nombre-lugar", x: cx.toFixed(1), y: cy.toFixed(1), dx: "0.9em", dy: "0.35em" });
        texto.textContent = lugar.nombre;
        capaLugares.append(texto);
      }
    }

    this.capaCampus = elemento("g");
    this.capaCerradas = elemento("g");
    this.capaHabitual = elemento("g");
    this.capaRuta = elemento("g");
    this.capaMarcas = elemento("g");
    svg.append(capaRed, this.capaCampus, this.capaCerradas, this.capaHabitual, this.capaRuta, capaLugares, this.capaMarcas);

    this.escucharPunteros();
    new ResizeObserver(() => this.aplicarVista(this.vista)).observe(svg);
    this.aplicarVista(this.completa);
  }

  // ------------------------------------------------------------------ proyección

  private x(lon: number): number {
    return (lon - this.lonMin) * this.metrosPorGradoLon;
  }

  private y(lat: number): number {
    return (this.latMax - lat) * METROS_POR_GRADO_LAT;
  }

  private coordenada(p: Punto): Coordenada {
    return { lat: this.latMax - p.y / METROS_POR_GRADO_LAT, lon: this.lonMin + p.x / this.metrosPorGradoLon };
  }

  /** Metros del mapa por píxel de pantalla con la vista actual. */
  private metrosPorPixel(): number {
    const ancho = this.svg.clientWidth || 1;
    return this.vista.ancho / ancho;
  }

  private aSvg(clienteX: number, clienteY: number): Punto {
    const r = this.svg.getBoundingClientRect();
    const u = this.metrosPorPixel();
    return { x: this.vista.x + (clienteX - r.left) * u, y: this.vista.y + (clienteY - r.top) * u };
  }

  private trazo(ids: readonly number[]): string {
    const partes: string[] = [];
    for (const id of ids) {
      const g = this.geometria[id];
      if (!g || g.length < 4) continue;
      let d = `M${g[0]!.toFixed(1)},${g[1]!.toFixed(1)}`;
      for (let i = 2; i < g.length; i += 2) d += `L${g[i]!.toFixed(1)},${g[i + 1]!.toFixed(1)}`;
      partes.push(d);
    }
    return partes.join("");
  }

  // ------------------------------------------------------------------ vista

  /** Ajusta la caja pedida a la proporción de la pantalla, sin pasar los límites de zoom. */
  private aplicarVista(caja: Caja): void {
    const anchoPx = this.svg.clientWidth || 1;
    const altoPx = this.svg.clientHeight || 1;
    const proporcion = altoPx / anchoPx;
    const centroX = caja.x + caja.ancho / 2;
    const centroY = caja.y + caja.alto / 2;
    let ancho = Math.max(caja.ancho, caja.alto / proporcion);
    ancho = Math.min(Math.max(ancho, ANCHO_MINIMO_M), Math.max(this.completa.ancho, this.completa.alto / proporcion) * 1.6);
    const alto = ancho * proporcion;
    this.vista = { x: centroX - ancho / 2, y: centroY - alto / 2, ancho, alto };
    this.svg.setAttribute("viewBox", `${this.vista.x.toFixed(1)} ${this.vista.y.toFixed(1)} ${ancho.toFixed(1)} ${alto.toFixed(1)}`);
    this.svg.style.setProperty("--u", (ancho / anchoPx).toFixed(4));
    this.svg.classList.toggle("lejos", ancho / anchoPx > METROS_POR_PIXEL_ETIQUETAS);
  }

  /** Acerca (factor < 1) o aleja (factor > 1) manteniendo fijo el punto dado. */
  zoom(factor: number, fijo?: Punto): void {
    const v = this.vista;
    const p = fijo ?? { x: v.x + v.ancho / 2, y: v.y + v.alto / 2 };
    const ancho = Math.max(v.ancho * factor, ANCHO_MINIMO_M);
    const f = ancho / v.ancho;
    const alto = v.alto * f;
    this.aplicarVista({ x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f, ancho, alto });
  }

  /** Muestra la ruta actual completa; si no hay ruta, toda el área. */
  encuadrar(): void {
    const c = this.cajaRuta ?? this.completa;
    const mx = c.ancho * MARGEN_ENCUADRE + 80;
    const my = c.alto * MARGEN_ENCUADRE + 80;
    this.aplicarVista({ x: c.x - mx, y: c.y - my, ancho: c.ancho + 2 * mx, alto: c.alto + 2 * my });
  }

  // ------------------------------------------------------------------ capas

  mostrarCerradas(ids: Iterable<number>): void {
    this.capaCerradas.replaceChildren(elemento("path", { class: "cerrada", d: this.trazo([...ids]) }));
  }

  mostrarRuta(ruta: RutaDibujo | null): void {
    this.capaHabitual.replaceChildren();
    this.capaRuta.replaceChildren();
    this.cajaRuta = null;
    if (!ruta) return;
    if (ruta.habitual.length > 0) this.capaHabitual.append(elemento("path", { class: "habitual", d: this.trazo(ruta.habitual) }));
    this.capaRuta.append(
      elemento("path", { class: "vehiculo", d: this.trazo(ruta.vehiculo) }),
      elemento("path", { class: "pie", d: this.trazo(ruta.pie) }),
    );
    this.cajaRuta = this.cajaDe([...ruta.vehiculo, ...ruta.pie]);
  }

  /** Dibuja (o borra, con null) los resultados de Campus; el tramo resaltado queda como encuadre. */
  mostrarCampus(campus: CampusDibujo | null): void {
    this.capaCampus.replaceChildren();
    if (!campus) return;
    for (const [i, nivel] of NIVELES_SATURACION.entries()) {
      const desde = i === 0 ? 0 : NIVELES_SATURACION[i - 1]!.hasta;
      const ids = campus.saturacion.filter(([, s]) => s > desde && s <= nivel.hasta).map(([id]) => id);
      this.capaCampus.append(elemento("path", { class: nivel.clase, d: this.trazo(ids) }));
    }
    if (campus.resaltado !== null) {
      this.capaCampus.append(elemento("path", { class: "resaltado", d: this.trazo([campus.resaltado]) }));
      this.cajaRuta = this.cajaDe([campus.resaltado]);
    }
    campus.cruces.forEach((c, i) => {
      const circulo = elemento("circle", { class: "cruce", cx: this.x(c.lon).toFixed(1), cy: this.y(c.lat).toFixed(1) });
      const titulo = elemento("title");
      titulo.textContent = `Cruce ${i + 1} con más exposición`;
      circulo.append(titulo);
      this.capaCampus.append(circulo);
    });
  }

  mostrarMarcas(marcas: Marcas): void {
    this.capaMarcas.replaceChildren();
    const poner = (c: Coordenada | undefined, clase: string, titulo: string): void => {
      if (!c) return;
      const circulo = elemento("circle", { class: clase, cx: this.x(c.lon).toFixed(1), cy: this.y(c.lat).toFixed(1) });
      const t = elemento("title");
      t.textContent = titulo;
      circulo.append(t);
      this.capaMarcas.append(circulo);
    };
    poner(marcas.destino, "marca-destino", marcas.nombreDestino ?? "Destino");
    if (marcas.destino && marcas.nombreDestino) {
      const texto = elemento("text", { x: this.x(marcas.destino.lon).toFixed(1), y: this.y(marcas.destino.lat).toFixed(1), dx: "1.1em", dy: "0.35em" });
      texto.textContent = marcas.nombreDestino;
      this.capaMarcas.append(texto);
    }
    poner(marcas.subida, "marca-bajada", "Subida");
    poner(marcas.bajada, "marca-bajada", "Punto de bajada");
    poner(marcas.origen, "marca-origen", "Origen");
  }

  private cajaDe(ids: readonly number[]): Caja | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const id of ids) {
      const g = this.geometria[id];
      if (!g) continue;
      for (let i = 0; i < g.length; i += 2) {
        x0 = Math.min(x0, g[i]!);
        x1 = Math.max(x1, g[i]!);
        y0 = Math.min(y0, g[i + 1]!);
        y1 = Math.max(y1, g[i + 1]!);
      }
    }
    return x0 === Infinity ? null : { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
  }

  /** El tramo más cercano al punto, si está a menos de RADIO_SELECCION_PX en pantalla. */
  private tramoCercano(p: Punto): number | null {
    let mejor: number | null = null;
    let mejorDistancia = RADIO_SELECCION_PX * this.metrosPorPixel();
    this.geometria.forEach((g, id) => {
      for (let i = 2; i < g.length; i += 2) {
        const d = distanciaASegmento(p, g[i - 2]!, g[i - 1]!, g[i]!, g[i + 1]!);
        if (d < mejorDistancia) {
          mejorDistancia = d;
          mejor = id;
        }
      }
    });
    return mejor;
  }

  // ------------------------------------------------------------------ mouse y dedos

  private escucharPunteros(): void {
    const svg = this.svg;

    svg.addEventListener("pointerdown", (e) => {
      svg.setPointerCapture(e.pointerId);
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.punteros.size === 1) {
        this.inicioToque = { x: e.clientX, y: e.clientY };
        this.arrastrado = false;
      } else {
        this.arrastrado = true; // dos dedos: nunca es un toque
        this.distanciaPinza = this.separacion();
      }
    });

    svg.addEventListener("pointermove", (e) => {
      const anterior = this.punteros.get(e.pointerId);
      if (!anterior) return;
      this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.punteros.size === 1) {
        const inicio = this.inicioToque;
        if (!this.arrastrado && inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > UMBRAL_ARRASTRE_PX) {
          this.arrastrado = true;
          svg.classList.add("arrastrando");
        }
        if (this.arrastrado) {
          const u = this.metrosPorPixel();
          const v = this.vista;
          this.aplicarVista({ ...v, x: v.x - (e.clientX - anterior.x) * u, y: v.y - (e.clientY - anterior.y) * u });
        }
      } else if (this.punteros.size === 2) {
        const distancia = this.separacion();
        if (distancia > 0 && this.distanciaPinza > 0) {
          const [a, b] = [...this.punteros.values()] as [Punto, Punto];
          this.zoom(this.distanciaPinza / distancia, this.aSvg((a.x + b.x) / 2, (a.y + b.y) / 2));
        }
        this.distanciaPinza = distancia;
      }
    });

    const soltar = (e: PointerEvent, cancelado: boolean): void => {
      if (!this.punteros.has(e.pointerId)) return;
      const eraElUnico = this.punteros.size === 1;
      this.punteros.delete(e.pointerId);
      if (eraElUnico) {
        svg.classList.remove("arrastrando");
        if (!this.arrastrado && !cancelado) {
          const p = this.aSvg(e.clientX, e.clientY);
          this.alTocar({ coordenada: this.coordenada(p), tramo: this.tramoCercano(p) });
        }
        this.inicioToque = null;
      }
    };
    svg.addEventListener("pointerup", (e) => soltar(e, false));
    svg.addEventListener("pointercancel", (e) => soltar(e, true));

    svg.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(e.deltaY * 0.0015), this.aSvg(e.clientX, e.clientY));
      },
      { passive: false },
    );
  }

  private separacion(): number {
    const [a, b] = [...this.punteros.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
