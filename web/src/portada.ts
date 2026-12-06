// Portada de Puntual: dibuja la red vial real de fondo, calcula en vivo un viaje de ejemplo
// (centro de Huancayo → UPLA en taxi, entrada 7:00) y muestra la comparación de Campus.
// Ningún número está escrito a mano: todos vienen de la API. Responsable: Jhonstyn Vega (interfaz).
import type { Mapa, RespuestaCampus, RespuestaPlan } from "../../src/compartido/api.ts";
import { pedirCampus, pedirMapa, pedirPlan } from "./api.ts";
import { baldosas } from "./baldosas.ts";
import { prepararInstalacion } from "./instalar.ts";

const EJEMPLO = {
  origen: { lat: -12.0686, lon: -75.2103 },
  destino: "Universidad Peruana Los Andes",
  entrada: "07:00",
  modo: "taxi",
  perfil: "equilibrada",
  lluvia: "sin",
} as const;

const NS = "http://www.w3.org/2000/svg";
const porId = (id: string): HTMLElement => document.getElementById(id)!;
const numero = (x: number): string => x.toLocaleString("es-PE", { maximumFractionDigits: 0 });

// Las láminas viven en laminas.<dominio> cuando la portada se sirve en puntual.<dominio>.
if (location.hostname.startsWith("puntual.")) {
  const enlace = porId("enlace-laminas") as HTMLAnchorElement;
  enlace.href = `https://laminas.${location.hostname.slice("puntual.".length)}/`;
  enlace.hidden = false;
}

/** Proyección simple a metros (suficiente para un sector de 10 km). */
const proyectar = (mapa: Mapa): ((lat: number, lon: number) => [number, number]) => {
  const { latMax, lonMin, latMin } = mapa.limites;
  const kLon = 111320 * Math.cos((((latMax + latMin) / 2) * Math.PI) / 180);
  return (lat, lon) => [(lon - lonMin) * kLon, (latMax - lat) * 110540];
};

const trazo = (mapa: Mapa, p: (lat: number, lon: number) => [number, number], ids: Iterable<number>): string => {
  let d = "";
  for (const id of ids) {
    const t = mapa.tramos[id];
    if (!t) continue;
    for (let i = 0; i < t.puntos.length; i += 2) {
      const [x, y] = p(t.puntos[i]!, t.puntos[i + 1]!);
      d += `${i === 0 ? "M" : "L"}${x.toFixed(0)} ${y.toFixed(0)}`;
    }
  }
  return d;
};

const camino = (d: string, clase: string): SVGPathElement => {
  const e = document.createElementNS(NS, "path");
  e.setAttribute("d", d);
  e.setAttribute("class", clase);
  return e;
};

const dibujarRed = (mapa: Mapa, plan: RespuestaPlan | null): void => {
  const svg = porId("red") as unknown as SVGSVGElement;
  const p = proyectar(mapa);
  const [ancho, alto] = p(mapa.limites.latMin, mapa.limites.lonMax);
  svg.setAttribute("viewBox", `0 0 ${ancho.toFixed(0)} ${alto.toFixed(0)}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
  const porClase = (c: string): number[] => mapa.tramos.filter((t) => t.clase === c).map((t) => t.id);
  svg.append(camino(trazo(mapa, p, porClase("local")), "local"), camino(trazo(mapa, p, porClase("principal")), "principal"));
  if (plan?.ok) {
    const v = plan.recomendada;
    const ruta = camino(trazo(mapa, p, v.tramosVehiculo), "ruta");
    const pie = camino(trazo(mapa, p, [...v.tramosPieInicio, ...v.tramosPieFinal]), "ruta-pie");
    svg.append(ruta, pie);
    for (const [c, clase] of [[plan.origenUbicado, "punto-origen"], [plan.destinoUbicado, "punto-destino"]] as const) {
      const [x, y] = p(c.lat, c.lon);
      const punto = document.createElementNS(NS, "circle");
      punto.setAttribute("cx", x.toFixed(0));
      punto.setAttribute("cy", y.toFixed(0));
      punto.setAttribute("r", "70");
      punto.setAttribute("class", clase);
      svg.append(punto);
    }
  }
  svg.classList.add("lista");
};

const mostrarBoleto = (plan: RespuestaPlan): void => {
  const hora = porId("b-hora");
  if (!plan.ok) {
    hora.replaceChildren(Object.assign(document.createElement("span"), { className: "rotulo", textContent: "No se pudo calcular el ejemplo." }));
    return;
  }
  const v = plan.recomendada;
  const etiqueta = Object.assign(document.createElement("span"), { className: "rotulo", textContent: "Sal de casa a las" });
  hora.replaceChildren(etiqueta, baldosas(v.salida, `Sal de casa a las ${v.salida}`));
  porId("b-entrada").textContent = plan.entrada.replace(/^0/, "");
  porId("b-viaje").textContent = `${numero(v.minutos.total)} min`;
};

const mostrarCampus = (r: RespuestaCampus): void => {
  if (!r.ok) return;
  const unico = r.escenarios.find((e) => e.nombre === "unico");
  const escalonado = r.escenarios.find((e) => e.nombre === "escalonado");
  if (!unico || !escalonado) return;
  const cambio = (a: number, b: number): string => {
    const x = Math.round((100 * (b - a)) / a);
    return `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x)} %`;
  };
  porId("c-minutos").textContent = cambio(unico.minutosPerdidos, escalonado.minutosPerdidos);
  porId("c-exposicion").textContent = cambio(unico.exposicion, escalonado.exposicion);
  porId("c-nota").textContent =
    `${numero(r.poblacion.estudiantes)} estudiantes simulados con los supuestos del informe, no datos reales. ` +
    "La encuesta a estudiantes los reemplazará.";
};

const iniciar = async (): Promise<void> => {
  let mapa: Mapa;
  try {
    mapa = await pedirMapa();
  } catch {
    porId("b-hora").textContent = "El servidor de Puntual no responde.";
    return;
  }
  porId("atribucion").textContent = mapa.atribucion;
  let plan: RespuestaPlan | null = null;
  try {
    plan = await pedirPlan({ ...EJEMPLO }, new AbortController().signal);
    mostrarBoleto(plan);
  } catch {
    porId("b-hora").textContent = "No se pudo calcular el ejemplo.";
  }
  dibujarRed(mapa, plan);

  // Campus simula al pedirlo: se carga cuando la sección está por verse.
  const seccion = porId("campus");
  const observador = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return;
    observador.disconnect();
    pedirCampus().then(mostrarCampus, () => undefined);
  }, { rootMargin: "300px" });
  observador.observe(seccion);
};

void iniciar();
prepararInstalacion();
