// Pestaña Campus: comparación de escenarios de entrada con la población simulada, saturación en el
// mapa, cruces con más exposición y puntos críticos. Responsable: Jhonstyn Vega (interfaz).
import type { Coordenada, EscenarioCampus, FranjaCampus, Mapa, Modo, RespuestaCampus } from "../../src/compartido/api.ts";
import { pedirCampus } from "./api.ts";
import type { VistaMapa } from "./mapa.ts";

const NOMBRE_ESCENARIO: Record<string, string> = {
  unico: "Entrada única (7:00)",
  escalonado: "Escalonada (7:00, 7:15, 7:30)",
};
const NOMBRE_MODO: Record<Modo, string> = { combi: "combi", taxi: "taxi", auto: "auto", pie: "a pie" };
const TRAMOS_A_MOSTRAR = 5;

const crear = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase = "", ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
};

const numero = (x: number, decimales = 0): string => x.toLocaleString("es-PE", { maximumFractionDigits: decimales, minimumFractionDigits: decimales });
/** '07:00' → '7:00'. */
const hora = (hhmm: string): string => hhmm.replace(/^0/, "");
const porcentaje = (x: number): string => `${numero(Math.abs(x) * 100)} %`;

type Datos = Extract<RespuestaCampus, { ok: true }>;

export class PanelCampus {
  private datos: Datos | null = null;
  private pedido: Promise<void> | null = null;
  private escenario = "unico";
  private hora = "07:00";
  private resaltado: number | null = null;
  private activo = false;
  private readonly contenedor: HTMLElement;
  private readonly vista: VistaMapa;
  private readonly mapa: Mapa;

  constructor(contenedor: HTMLElement, vista: VistaMapa, mapa: Mapa) {
    this.contenedor = contenedor;
    this.vista = vista;
    this.mapa = mapa;
  }

  /** Muestra la pestaña; la primera vez pide la simulación al servidor. */
  async activar(): Promise<void> {
    this.activo = true;
    this.vista.mostrarRuta(null);
    const upla = this.mapa.lugares.find((l) => l.tipo === "universidad" && l.nombre === "Universidad Peruana Los Andes");
    this.vista.mostrarMarcas(upla ? { destino: upla, nombreDestino: upla.nombre } : {});
    if (!this.datos) {
      this.contenedor.replaceChildren(crear("p", "nota", "Simulando la llegada de los estudiantes a la universidad..."));
      this.pedido ??= this.cargar();
      await this.pedido;
    }
    if (this.activo) this.dibujar();
  }

  desactivar(): void {
    this.activo = false;
    this.vista.mostrarCampus(null);
  }

  /** Texto para un toque en el mapa: la saturación del tramo en la franja que se ve. */
  describirTramo(tramo: number): string {
    const nombre = this.mapa.tramos[tramo]?.nombre || "Calle sin nombre";
    const par = this.franja()?.mapa.find(([id]) => id === tramo);
    return par ? `${nombre}: saturación ${numero(par[1], 2)}` : `${nombre}: saturación menor a ${numero(0.8, 1)}`;
  }

  private async cargar(): Promise<void> {
    let r: RespuestaCampus;
    try {
      r = await pedirCampus();
    } catch {
      r = { ok: false, mensaje: "No se pudo conectar con el servidor de Puntual. ¿Sigue abierto npm start?" };
    }
    if (r.ok) this.datos = r;
    else {
      this.pedido = null; // se puede reintentar al volver a la pestaña
      this.contenedor.replaceChildren(crear("div", "caja-error", r.mensaje));
    }
  }

  private escenarioActual(): EscenarioCampus | undefined {
    return this.datos?.escenarios.find((e) => e.nombre === this.escenario);
  }

  private franja(): FranjaCampus | undefined {
    return this.escenarioActual()?.franjas.find((f) => f.hora === this.hora);
  }

  private resaltar(tramo: number): void {
    this.resaltado = this.resaltado === tramo ? null : tramo;
    this.dibujarMapa();
    if (this.resaltado !== null) this.vista.encuadrar();
  }

  private dibujarMapa(): void {
    const f = this.franja();
    if (!this.activo || !f) return;
    const cruces: Coordenada[] = f.cruces.map(({ lat, lon }) => ({ lat, lon }));
    this.vista.mostrarCampus({ saturacion: f.mapa, cruces, resaltado: this.resaltado });
  }

  private dibujar(): void {
    const d = this.datos;
    if (!d) return;
    this.contenedor.replaceChildren(
      ...this.bloquePoblacion(d),
      ...this.bloqueComparacion(d),
      ...this.bloqueFranja(),
      ...this.bloqueCriticos(d),
      crear(
        "p",
        "nota",
        `Simulación en ${numero(d.milisegundos)} ms. Los resultados se guardan en datos/puntual.db y la comparación sale de las consultas Q4 y Q5.`,
      ),
    );
    this.dibujarMapa();
  }

  private bloquePoblacion(d: Datos): HTMLElement[] {
    const p = d.poblacion;
    const mezcla = (Object.keys(p.mezcla) as Modo[]).map((m) => `${NOMBRE_MODO[m]} ${numero(p.mezcla[m])}`).join(", ");
    return [
      crear(
        "div",
        "caja-aviso",
        crear("strong", "", "Población simulada, no datos reales"),
        `${numero(p.estudiantes)} estudiantes que llegan a la ${d.destino} desde ${numero(p.zonas)} zonas de 250 m (${mezcla}; semilla ${p.semilla}). ` +
          "Son los supuestos del informe mientras no haya encuesta.",
      ),
    ];
  }

  private bloqueComparacion(d: Datos): HTMLElement[] {
    const cuerpo = crear("tbody");
    for (const e of d.escenarios) {
      cuerpo.append(
        crear(
          "tr",
          e.nombre === this.escenario ? "elegido" : "",
          crear("td", "", NOMBRE_ESCENARIO[e.nombre] ?? e.nombre),
          crear("td", "numero", numero(e.minutosPerdidos)),
          crear("td", "numero", numero(e.exposicion)),
        ),
      );
    }
    const cabeza = crear("thead", "", crear("tr", "", crear("th", "", "Escenario"), crear("th", "numero", "Min. perdidos"), crear("th", "numero", "Exposición")));
    const unico = d.escenarios.find((e) => e.nombre === "unico");
    const escalonado = d.escenarios.find((e) => e.nombre === "escalonado");
    const hijos: HTMLElement[] = [crear("h2", "", "Entrada única o escalonada"), crear("table", "", cabeza, cuerpo)];
    if (unico && escalonado) {
      const minutos = 1 - escalonado.minutosPerdidos / unico.minutosPerdidos;
      const exposicion = 1 - escalonado.exposicion / unico.exposicion;
      const cambio = (x: number, plural: boolean): string => {
        const n = plural ? "n" : "";
        return x > 0 ? `baja${n} un ${porcentaje(x)}` : `no baja${n} (sube${n} un ${porcentaje(x)})`;
      };
      hijos.push(
        crear(
          "p",
          "",
          `Con la entrada escalonada, los minutos-vehículo perdidos por congestión ${cambio(minutos, true)} y la exposición de los peatones en los cruces ${cambio(exposicion, false)}. ` +
            "Es el resultado de la hipótesis H1 con la población simulada.",
        ),
      );
    }
    hijos.push(
      crear(
        "p",
        "nota",
        "Minutos perdidos: suma, en todos los tramos y en las tres franjas, de vehículos por los minutos de más que tardan por la congestión (función BPR). " +
          "Exposición: peatones que pasan por cada cruce por los vehículos que llegan a él.",
      ),
    );
    return hijos;
  }

  private selector(nombre: string, opciones: [string, string][], elegido: string, alCambiar: (valor: string) => void): HTMLElement {
    const grupo = crear("div", "selector");
    grupo.setAttribute("role", "radiogroup");
    for (const [valor, texto] of opciones) {
      const entrada = crear("input");
      entrada.type = "radio";
      entrada.name = nombre;
      entrada.value = valor;
      entrada.checked = valor === elegido;
      entrada.addEventListener("change", () => alCambiar(valor));
      grupo.append(crear("label", "", entrada, texto));
    }
    return grupo;
  }

  private bloqueFranja(): HTMLElement[] {
    const e = this.escenarioActual();
    const f = this.franja();
    if (!e || !f) return [];
    const hijos: HTMLElement[] = [
      crear("h2", "", "Ver en el mapa"),
      this.selector("campus-escenario", this.datos!.escenarios.map((x) => [x.nombre, NOMBRE_ESCENARIO[x.nombre] ?? x.nombre]), this.escenario, (v) => {
        this.escenario = v;
        this.dibujar();
      }),
      this.selector("campus-franja", e.franjas.map((x) => [x.hora, `Entran a las ${hora(x.hora)}`]), this.hora, (v) => {
        this.hora = v;
        this.dibujar();
      }),
    ];
    if (f.estudiantes === 0) {
      hijos.push(crear("p", "", "En esta franja no entra nadie: solo hay tráfico de fondo."));
    } else {
      const modos = (Object.keys(f.asignados) as Modo[]).filter((m) => f.asignados[m] > 0).map((m) => `${numero(f.asignados[m])} ${NOMBRE_MODO[m]}`);
      hijos.push(
        crear(
          "p",
          "",
          `${numero(f.estudiantes)} estudiantes entran a las ${hora(f.hora)}: ${modos.join(", ")}` +
            (f.sinRuta > 0 ? `; ${numero(f.sinRuta)} sin ruta.` : "."),
        ),
      );
    }

    // Q4 da los diez tramos más saturados; varios suelen ser cuadras seguidas de la misma calle.
    const calles = new Map<string, { id: number; saturacion: number; tramos: number }>();
    for (const t of f.saturados) {
      const calle = calles.get(t.nombre);
      if (calle) calle.tramos++;
      else calles.set(t.nombre, { id: t.id, saturacion: t.saturacion, tramos: 1 });
    }
    const lista = crear("ol", "calles");
    for (const [nombre, c] of [...calles].slice(0, TRAMOS_A_MOSTRAR)) {
      const cuadras = c.tramos > 1 ? ` (${c.tramos} tramos)` : "";
      const boton = crear("button", "boton-texto", `${nombre}${cuadras}: hasta ${numero(c.saturacion, 2)}`);
      boton.type = "button";
      boton.addEventListener("click", () => this.resaltar(c.id));
      lista.append(crear("li", c.id === this.resaltado ? "elegido" : "", boton));
    }
    hijos.push(
      crear("h2", "", "Tramos más saturados"),
      lista,
      crear("p", "nota", "Entre los diez tramos más saturados (consulta Q4). Saturación = vehículos / capacidad en 15 minutos, con el tráfico de fondo; más de 1 significa cola. Toca una calle para verla en el mapa."),
    );

    if (f.cruces.length > 0) {
      const cruces = crear("ol", "calles");
      for (const c of f.cruces) cruces.append(crear("li", "", `${numero(c.peatones)} peatones × ${numero(c.vehiculos)} vehículos`));
      hijos.push(crear("h2", "", "Cruces con más exposición"), cruces);
    }
    return hijos;
  }

  private bloqueCriticos(d: Datos): HTMLElement[] {
    if (d.criticos.length === 0) return [];
    const cuerpo = crear("tbody");
    for (const p of d.criticos) {
      const boton = crear("button", "boton-texto", p.nombre);
      boton.type = "button";
      boton.addEventListener("click", () => this.resaltar(p.tramo));
      cuerpo.append(
        crear(
          "tr",
          p.tramo === this.resaltado ? "elegido" : "",
          crear("td", "", boton),
          crear("td", "numero", numero(p.usuarios)),
          crear("td", "numero", numero(p.minutosTotales)),
          crear("td", "numero", numero(p.aumentoPorAfectado, 1)),
        ),
      );
    }
    const cabeza = crear(
      "thead",
      "",
      crear("tr", "", crear("th", "", "Si se cierra"), crear("th", "numero", "Usuarios"), crear("th", "numero", "+ min total"), crear("th", "numero", "+ min c/u")),
    );
    const sinRuta = d.criticos.filter((p) => p.sinRuta > 0);
    return [
      crear("h2", "", "Puntos críticos (entrada única, 7:00)"),
      crear("table", "", cabeza, cuerpo),
      crear(
        "p",
        "nota",
        "Se cierra cada calle, una por vez, con los tiempos de la hora punta ya congestionada, y se suman los minutos de desvío de los estudiantes en taxi o auto. " +
          "Usuarios: los que pasaban por ella. + min c/u: aumento medio para ellos." +
          (sinRuta.length > 0 ? ` Con ${sinRuta.map((p) => p.nombre).join(", ")} cerrada, algunos se quedan sin ruta.` : ""),
      ),
    ];
  }
}
