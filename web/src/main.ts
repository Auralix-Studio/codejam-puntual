// Página de Puntual: formulario, resultado y mapa. Responsable: Jhonstyn Vega (interfaz).
import type { Coordenada, Lluvia, Mapa, Modo, PedidoPlan, Perfil, RespuestaPlan, ViajeRespuesta } from "../../src/compartido/api.ts";
import { pedirMapa, pedirPlan } from "./api.ts";
import { baldosas } from "./baldosas.ts";
import { PanelCampus } from "./campus.ts";
import { prepararInstalacion } from "./instalar.ts";
import { VistaMapa } from "./mapa.ts";

/** Punto de partida de ejemplo al abrir la página (centro de Huancayo); el usuario lo cambia tocando el mapa. */
const ORIGEN_INICIAL: Coordenada = { lat: -12.0686, lon: -75.2103 };
const DESTINO_INICIAL = "Universidad Peruana Los Andes";
const ESPERA_RECALCULO_MS = 150;
const CALLES_A_MOSTRAR = 8;

const NOMBRE_PERFIL: Record<Perfil, string> = {
  rapida: "La más rápida",
  equilibrada: "Equilibrada",
  segura: "La más segura",
  accesible: "Accesible",
};

const porId = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Falta el elemento #${id} en index.html`);
  return e as T;
};

const formulario = porId<HTMLFormElement>("formulario");
const campoDestino = porId<HTMLSelectElement>("destino");
const campoEntrada = porId<HTMLInputElement>("entrada");
const campoModo = porId<HTMLSelectElement>("modo");
const campoLinea = porId<HTMLSelectElement>("linea");
const filaLinea = porId<HTMLElement>("campo-linea");
const campoPerfil = porId<HTMLSelectElement>("perfil");
const campoLluvia = porId<HTMLSelectElement>("lluvia");
const textoOrigen = porId<HTMLElement>("origen-texto");
const textoCerradas = porId<HTMLElement>("cerradas-texto");
const botonAbrirTodas = porId<HTMLButtonElement>("abrir-todas");
const resultado = porId<HTMLElement>("resultado");
const estadoMapa = porId<HTMLElement>("estado-mapa");
const svg = document.getElementById("mapa") as unknown as SVGSVGElement;
const pestanaViaje = porId<HTMLButtonElement>("pestana-viaje");
const pestanaCampus = porId<HTMLButtonElement>("pestana-campus");
const vistaViaje = porId<HTMLElement>("vista-viaje");
const vistaCampus = porId<HTMLElement>("vista-campus");

/** Crea un elemento HTML con clase y contenido (texto o nodos). Nunca interpreta HTML. */
const crear = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase = "", ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  e.append(...hijos);
  return e;
};

const minutos = (m: number): string => `${m.toLocaleString("es-PE", { maximumFractionDigits: 1 })} min`;

// ---------------------------------------------------------------------------------------------

type Estado = {
  mapa: Mapa;
  vista: VistaMapa;
  origen: Coordenada;
  origenDeEjemplo: boolean;
  cerrados: Set<number>;
  controlador: AbortController | null;
  temporizador: number | undefined;
  primeraRuta: boolean;
  campus: PanelCampus;
  enCampus: boolean;
};

const leerPedido = (e: Estado): PedidoPlan => ({
  origen: e.origen,
  destino: campoDestino.value,
  entrada: campoEntrada.value,
  modo: campoModo.value as Modo,
  perfil: campoPerfil.value as Perfil,
  lluvia: campoLluvia.value as Lluvia,
  cerrados: [...e.cerrados],
  linea: campoModo.value === "combi" ? campoLinea.value : undefined,
});

const programarCalculo = (e: Estado): void => {
  window.clearTimeout(e.temporizador);
  e.temporizador = window.setTimeout(() => void calcular(e), ESPERA_RECALCULO_MS);
};

const calcular = async (e: Estado): Promise<void> => {
  if (!campoEntrada.value) return;
  e.controlador?.abort();
  const controlador = new AbortController();
  e.controlador = controlador;
  resultado.classList.add("cargando");
  let respuesta: RespuestaPlan;
  try {
    respuesta = await pedirPlan(leerPedido(e), controlador.signal);
  } catch (error) {
    if (controlador.signal.aborted) return; // lo reemplazó un pedido más nuevo
    respuesta = { ok: false, mensaje: "No se pudo conectar con el servidor de Puntual. Revisa la conexión o, en la laptop, que siga abierto npm start." };
  }
  if (controlador !== e.controlador || e.enCampus) return;
  resultado.classList.remove("cargando");
  mostrarResultado(e, respuesta);
};

// ---------------------------------------------------------------------------------------------
// Resultado

const textoBajada = (modo: Modo, v: ViajeRespuesta): string | null => {
  if (modo === "pie") return null;
  if (v.directo) return modo === "combi" ? "La combi te deja en la puerta." : "El vehículo te deja en la puerta: no hay un punto de bajada más conveniente.";
  const caminata = minutos(v.minutos.pieFinal);
  if (modo === "taxi") return `Pide que te dejen en el punto azul del mapa; desde ahí caminas ${caminata}.`;
  if (modo === "auto") return `Estaciona en el punto azul del mapa; desde ahí caminas ${caminata}.`;
  return `Bájate de la combi en el punto azul del mapa; desde ahí caminas ${caminata}.`;
};

const partesDelViaje = (modo: Modo, v: ViajeRespuesta): { nombre: string; valor: number; color: string }[] => {
  const m = v.minutos;
  if (modo === "pie") return [{ nombre: "A pie", valor: m.total, color: "var(--barra-pie)" }];
  const vehiculo = { taxi: "En taxi", auto: "En auto", combi: "En combi" }[modo];
  const transbordo = { taxi: "Bajar del taxi", auto: "Estacionar", combi: "Esperar la combi" }[modo];
  return [
    { nombre: "Caminar hasta el vehículo", valor: m.pieInicio, color: "var(--barra-pie)" },
    { nombre: transbordo, valor: m.transbordo, color: "var(--barra-transbordo)" },
    { nombre: vehiculo, valor: m.vehiculo, color: "var(--barra-vehiculo)" },
    { nombre: "Caminar hasta la puerta", valor: m.pieFinal, color: "var(--barra-pie)" },
  ].filter((p) => p.valor >= 0.05);
};

const bloqueDesglose = (modo: Modo, v: ViajeRespuesta): HTMLElement[] => {
  const partes = partesDelViaje(modo, v);
  const barra = crear("div", "barra");
  const lista = crear("ul", "desglose");
  for (const p of partes) {
    const tramo = crear("span");
    tramo.style.width = `${(100 * p.valor) / v.minutos.total}%`;
    tramo.style.background = p.color;
    tramo.title = `${p.nombre}: ${minutos(p.valor)}`;
    barra.append(tramo);
    const marca = crear("i");
    marca.style.background = p.color;
    lista.append(crear("li", "", crear("span", "", marca, p.nombre), crear("span", "", minutos(p.valor))));
  }
  return [barra, lista];
};

const bloquePerfiles = (r: Extract<RespuestaPlan, { ok: true }>, perfilElegido: Perfil): HTMLElement[] => {
  if (r.perfiles.length === 0) return [];
  const [primero] = r.perfiles;
  if (primero && r.perfiles.every((p) => p.minutos === primero.minutos && p.riesgo === primero.riesgo)) {
    return [
      crear("h2", "", "Rápida o segura"),
      crear("p", "nota", "En este viaje todas las prioridades dan la misma ruta: no hay tramos a pie con riesgo que evitar."),
    ];
  }
  const cuerpo = crear("tbody");
  for (const p of r.perfiles) {
    const fila = crear(
      "tr",
      p.perfil === perfilElegido ? "elegido" : "",
      crear("td", "", NOMBRE_PERFIL[p.perfil]),
      crear("td", "numero", minutos(p.minutos)),
      crear("td", "numero", p.riesgo.toLocaleString("es-PE", { maximumFractionDigits: 2 })),
    );
    cuerpo.append(fila);
  }
  const cabeza = crear("thead", "", crear("tr", "", crear("th", "", "Prioridad"), crear("th", "numero", "Viaje"), crear("th", "numero", "Exposición")));
  return [
    crear("h2", "", "Rápida o segura"),
    crear("table", "", cabeza, cuerpo),
    crear("p", "nota", "Exposición: minutos caminados por cada tramo multiplicados por su nivel de riesgo (pasajes, calles sin luz de noche, zonas reportadas). Menos es mejor."),
  ];
};

const mostrarResultado = (e: Estado, r: RespuestaPlan): void => {
  const modo = campoModo.value as Modo;
  if (!r.ok) {
    resultado.replaceChildren(crear("div", "caja-error", r.mensaje));
    e.vista.mostrarRuta(null);
    e.vista.mostrarMarcas({ origen: e.origen });
    return;
  }

  const v = r.recomendada;
  const hijos: (HTMLElement | null)[] = [
    crear("div", "salida", crear("span", "texto", "Sal de casa a las"), baldosas(v.salida, `Sal de casa a las ${v.salida}`)),
    crear("p", "detalle", `Llegas hacia las ${v.llegadaEstimada} · entrada ${r.entrada} · viaje de ${minutos(v.minutos.total)}`),
  ];

  if (r.aviso && r.habitual) {
    hijos.push(
      crear(
        "div",
        "caja-aviso",
        crear("strong", "", `Sal ${r.aviso.minutosAntes} min antes de lo habitual`),
        `Sin estas condiciones saldrías a las ${r.habitual.salida}. Motivo: ${r.aviso.causas.join("; ")}.`,
      ),
    );
  }

  const bajada = textoBajada(modo, v);
  if (bajada) hijos.push(crear("p", "", bajada));
  hijos.push(...bloqueDesglose(modo, v));

  if (v.calles.length > 0) {
    const lista = crear("ol", "calles");
    for (const calle of v.calles.slice(0, CALLES_A_MOSTRAR)) lista.append(crear("li", "", calle));
    if (v.calles.length > CALLES_A_MOSTRAR) lista.append(crear("li", "", `y ${v.calles.length - CALLES_A_MOSTRAR} calles más`));
    hijos.push(crear("h2", "", "Por dónde"), lista);
  }

  hijos.push(...bloquePerfiles(r, campoPerfil.value as Perfil));
  hijos.push(
    crear(
      "p",
      "nota",
      `Margen de puntualidad q = ${r.margen.toLocaleString("es-PE")} (aún sin historial de viajes propios) y 5 min de colchón. ` +
        "Los tiempos son estimaciones del modelo sobre la red de OpenStreetMap, no mediciones.",
    ),
  );
  resultado.replaceChildren(...hijos.filter((h): h is HTMLElement => h !== null));

  const habitual = r.aviso && r.habitual ? [...r.habitual.tramosPieInicio, ...r.habitual.tramosVehiculo, ...r.habitual.tramosPieFinal] : [];
  e.vista.mostrarRuta({ vehiculo: v.tramosVehiculo, pie: [...v.tramosPieInicio, ...v.tramosPieFinal], habitual });
  e.vista.mostrarMarcas({
    origen: e.origen,
    destino: r.destinoUbicado,
    nombreDestino: campoDestino.value,
    bajada: modo !== "pie" && !v.directo ? v.bajada : undefined,
    subida: modo === "combi" && v.subida ? v.subida : undefined,
  });
  if (e.primeraRuta) {
    e.primeraRuta = false;
    e.vista.encuadrar();
  }
};

// ---------------------------------------------------------------------------------------------
// Interacción

const avisarEnMapa = (texto: string): void => {
  estadoMapa.textContent = texto;
  estadoMapa.hidden = false;
  window.clearTimeout(Number(estadoMapa.dataset.temporizador));
  estadoMapa.dataset.temporizador = String(window.setTimeout(() => (estadoMapa.hidden = true), 3000));
};

const actualizarOrigen = (e: Estado): void => {
  const { lat, lon } = e.origen;
  textoOrigen.textContent = `${lat.toFixed(5)}, ${lon.toFixed(5)}${e.origenDeEjemplo ? " (ejemplo: centro de Huancayo)" : ""}`;
};

const actualizarCerradas = (e: Estado): void => {
  const n = e.cerrados.size;
  textoCerradas.textContent = n === 0 ? "Ninguna calle cerrada" : n === 1 ? "1 tramo cerrado" : `${n} tramos cerrados`;
  botonAbrirTodas.hidden = n === 0;
  e.vista.mostrarCerradas(e.cerrados);
};

const modoDeClic = (): "origen" | "cerrar" => ((formulario.elements.namedItem("clic") as RadioNodeList).value === "cerrar" ? "cerrar" : "origen");

/** Cambia entre "Mi viaje" y "Campus": cada pestaña dibuja sus propias capas en el mismo mapa. */
const cambiarPestana = (e: Estado, campus: boolean): void => {
  if (e.enCampus === campus) return;
  e.enCampus = campus;
  pestanaViaje.setAttribute("aria-selected", String(!campus));
  pestanaCampus.setAttribute("aria-selected", String(campus));
  vistaViaje.hidden = campus;
  vistaCampus.hidden = !campus;
  document.querySelector(".app")?.classList.toggle("en-campus", campus);
  svg.classList.toggle("modo-cerrar", !campus && modoDeClic() === "cerrar");
  if (campus) {
    e.controlador?.abort();
    e.vista.mostrarCerradas([]);
    void e.campus.activar();
  } else {
    e.campus.desactivar();
    e.vista.mostrarCerradas(e.cerrados);
    e.vista.mostrarMarcas({ origen: e.origen });
    void calcular(e);
  }
};

const iniciar = async (): Promise<void> => {
  let mapa: Mapa;
  try {
    mapa = await pedirMapa();
  } catch {
    resultado.replaceChildren(crear("div", "caja-error", "No se pudo cargar el mapa. Inicia el servidor con npm start y recarga la página."));
    return;
  }

  for (const destino of mapa.destinos) campoDestino.append(new Option(destino, destino, false, destino === DESTINO_INICIAL));
  if (mapa.lineas.length > 0) {
    campoModo.append(new Option("Combi", "combi"));
    for (const linea of mapa.lineas) campoLinea.append(new Option(linea, linea));
  }
  porId("atribucion").textContent = mapa.atribucion;

  const vista = new VistaMapa(svg, mapa);
  const e: Estado = {
    mapa,
    vista,
    origen: ORIGEN_INICIAL,
    origenDeEjemplo: true,
    cerrados: new Set(),
    controlador: null,
    temporizador: undefined,
    primeraRuta: true,
    campus: new PanelCampus(vistaCampus, vista, mapa),
    enCampus: false,
  };

  e.vista.alTocar = ({ coordenada, tramo }) => {
    if (e.enCampus) {
      if (tramo !== null) avisarEnMapa(e.campus.describirTramo(tramo));
      return;
    }
    if (modoDeClic() === "origen") {
      e.origen = coordenada;
      e.origenDeEjemplo = false;
      actualizarOrigen(e);
      e.vista.mostrarMarcas({ origen: coordenada });
      programarCalculo(e);
      return;
    }
    if (tramo === null) {
      avisarEnMapa("Toca más cerca de una calle para cerrarla.");
      return;
    }
    const nombre = mapa.tramos[tramo]?.nombre || "calle sin nombre";
    if (e.cerrados.delete(tramo)) avisarEnMapa(`Abierta: ${nombre}`);
    else {
      e.cerrados.add(tramo);
      avisarEnMapa(`Cerrada: ${nombre}`);
    }
    actualizarCerradas(e);
    programarCalculo(e);
  };

  formulario.addEventListener("submit", (ev) => ev.preventDefault());
  formulario.addEventListener("change", (ev) => {
    const objetivo = ev.target as HTMLInputElement;
    if (objetivo.name === "clic") {
      svg.classList.toggle("modo-cerrar", modoDeClic() === "cerrar");
      return;
    }
    filaLinea.hidden = campoModo.value !== "combi";
    programarCalculo(e);
  });
  botonAbrirTodas.addEventListener("click", () => {
    e.cerrados.clear();
    actualizarCerradas(e);
    programarCalculo(e);
  });
  pestanaViaje.addEventListener("click", () => cambiarPestana(e, false));
  pestanaCampus.addEventListener("click", () => cambiarPestana(e, true));
  porId("acercar").addEventListener("click", () => e.vista.zoom(0.6));
  porId("alejar").addEventListener("click", () => e.vista.zoom(1 / 0.6));
  porId("encuadrar").addEventListener("click", () => e.vista.encuadrar());

  actualizarOrigen(e);
  actualizarCerradas(e);
  e.vista.mostrarMarcas({ origen: e.origen });
  // La portada enlaza a /app/#campus para abrir directamente la comparación de horarios.
  if (location.hash === "#campus") cambiarPestana(e, true);
  else await calcular(e);
};

void iniciar();

prepararInstalacion();
