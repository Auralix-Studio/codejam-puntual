// Lógica de la API, separada del HTTP para poder probarla: valida el pedido, llama al núcleo
// y arma la respuesta.
// Responsable: Alessandro Villogas (servidor), con Jhonstyn Vega (interfaz).
import type {
  ComparacionPerfil,
  Coordenada,
  Mapa,
  PedidoPlan,
  RespuestaPlan,
  TramoMapa,
  ViajeRespuesta,
} from "../compartido/api.ts";
import { puntosDeBajada, ubicar, ubicarLugar, ubicarPeatonal, type RedPreparada } from "../nucleo/contexto.ts";
import { aHora, aMinutos } from "../nucleo/horas.ts";
import { MARGEN_SIN_HISTORIAL, VIAS_PRINCIPALES, type Lluvia, type Modo, type Perfil } from "../nucleo/parametros.ts";
import { inicioDeFranja, planificarSalida, type SalidaConViaje } from "../nucleo/salida.ts";
import { mejorViaje, type Consulta, type Linea } from "../nucleo/transbordo.ts";

const MODOS: readonly Modo[] = ["pie", "combi", "taxi", "auto"];
const PERFILES: readonly Perfil[] = ["rapida", "equilibrada", "segura", "accesible"];
const LLUVIAS: readonly Lluvia[] = ["sin", "ligera", "intensa"];
const MAXIMO_CERRADOS = 200;

export type Servicio = {
  ctx: RedPreparada;
  lineas: Map<string, Linea>;
  candidatosTaxi: number[];
  candidatosAuto: number[];
  destinos: string[];
  limites: Mapa["limites"];
};

export const crearServicio = (ctx: RedPreparada, lineas: Map<string, Linea>): Servicio => {
  const lats = ctx.red.nodos.map(([lat]) => lat);
  const lons = ctx.red.nodos.map(([, lon]) => lon);
  const destinos = [...new Set(ctx.red.lugares.filter((l) => l.tipo === "universidad" && l.nombre).map((l) => l.nombre))];
  return {
    ctx,
    lineas,
    candidatosTaxi: puntosDeBajada(ctx, ["paradero", "estacionamiento"]),
    candidatosAuto: puntosDeBajada(ctx, ["estacionamiento"]),
    destinos,
    limites: { latMin: Math.min(...lats), latMax: Math.max(...lats), lonMin: Math.min(...lons), lonMax: Math.max(...lons) },
  };
};

const redondear = (x: number, decimales: number): number => Number(x.toFixed(decimales));

/** La red lista para dibujar: cada tramo con su clase y sus coordenadas. */
export const construirMapa = (s: Servicio): Mapa => {
  const tramos: TramoMapa[] = s.ctx.red.tramos.map((t) => ({
    id: t.id,
    clase: VIAS_PRINCIPALES.has(t.tipo) ? "principal" : t.veh ? "local" : "peatonal",
    nombre: t.nombre,
    puntos: t.geom.flatMap(([lat, lon]) => [redondear(lat, 6), redondear(lon, 6)]),
  }));
  return {
    limites: s.limites,
    tramos,
    lugares: s.ctx.red.lugares.map((l) => ({ nombre: l.nombre, tipo: l.tipo, lat: l.lat, lon: l.lon })),
    destinos: s.destinos,
    lineas: [...s.lineas.keys()],
    atribucion: "© colaboradores de OpenStreetMap (ODbL)",
  };
};

// ---------------------------------------------------------------------------------------------
// Validación del pedido: cualquier dato que llegue de la red se revisa antes de usarlo.

class PedidoInvalido extends Error {}

const exigir = (condicion: boolean, mensaje: string): void => {
  if (!condicion) throw new PedidoInvalido(mensaje);
};

const esNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export const validarPedido = (s: Servicio, cuerpo: unknown): PedidoPlan => {
  exigir(typeof cuerpo === "object" && cuerpo !== null, "El pedido debe ser un objeto JSON.");
  const p = cuerpo as Record<string, unknown>;
  const origen = p.origen as Record<string, unknown> | undefined;
  exigir(esNumero(origen?.lat) && esNumero(origen?.lon), "Indica el origen con lat y lon.");
  const { lat, lon } = origen as { lat: number; lon: number };
  const { latMin, latMax, lonMin, lonMax } = s.limites;
  exigir(lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax, "El origen está fuera del área de estudio.");
  exigir(typeof p.destino === "string" && s.destinos.includes(p.destino), "Elige un destino de la lista.");
  exigir(typeof p.entrada === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.entrada), "La hora de entrada debe tener el formato hh:mm.");
  exigir(MODOS.includes(p.modo as Modo), "Modo desconocido.");
  exigir(PERFILES.includes(p.perfil as Perfil), "Perfil desconocido.");
  exigir(LLUVIAS.includes(p.lluvia as Lluvia), "Valor de lluvia desconocido.");
  if (p.margen !== undefined) exigir(esNumero(p.margen) && p.margen >= 1 && p.margen <= 3, "El margen debe estar entre 1 y 3.");
  if (p.cerrados !== undefined) {
    exigir(Array.isArray(p.cerrados) && p.cerrados.length <= MAXIMO_CERRADOS, `Se pueden cerrar hasta ${MAXIMO_CERRADOS} tramos.`);
    const total = s.ctx.red.tramos.length;
    exigir((p.cerrados as unknown[]).every((id) => Number.isInteger(id) && (id as number) >= 0 && (id as number) < total), "Tramo cerrado inválido.");
  }
  if (p.modo === "combi") {
    exigir(s.lineas.size > 0, "Todavía no hay líneas de combi cargadas (datos/lineas_combi.json).");
    exigir(typeof p.linea === "string" && s.lineas.has(p.linea), "Elige una línea de combi de la lista.");
  }
  return p as unknown as PedidoPlan;
};

// ---------------------------------------------------------------------------------------------

const coordenadaDe = (s: Servicio, nodo: number): Coordenada => {
  const [lat, lon] = s.ctx.red.nodos[nodo]!;
  return { lat, lon };
};

const callesDe = (s: Servicio, tramos: readonly number[]): string[] => {
  const calles: string[] = [];
  for (const id of tramos) {
    const nombre = s.ctx.red.tramos[id]!.nombre;
    if (nombre && calles.at(-1) !== nombre) calles.push(nombre);
  }
  return calles;
};

const aRespuesta = (s: Servicio, r: SalidaConViaje): ViajeRespuesta => {
  const v = r.viaje;
  const m = v.minutos;
  return {
    salida: aHora(r.salida),
    llegadaEstimada: aHora(r.salida + Math.ceil(m.total)),
    minutos: {
      pieInicio: redondear(m.pieInicio, 1),
      transbordo: redondear(m.transbordo, 1),
      vehiculo: redondear(m.vehiculo, 1),
      pieFinal: redondear(m.pieFinal, 1),
      total: redondear(m.total, 1),
    },
    riesgo: redondear(v.riesgo, 2),
    directo: v.directo,
    subida: v.subida === undefined ? null : coordenadaDe(s, v.subida),
    bajada: coordenadaDe(s, v.bajada),
    tramosPieInicio: v.tramosPieInicio,
    tramosVehiculo: v.tramosVehiculo,
    tramosPieFinal: v.tramosPieFinal,
    calles: callesDe(s, v.tramosVehiculo.length > 0 ? v.tramosVehiculo : v.tramosPieFinal),
  };
};

/** Responde POST /api/plan. Nunca lanza: los errores vuelven como { ok: false, mensaje }. */
export const responderPlan = (s: Servicio, cuerpo: unknown): RespuestaPlan => {
  let pedido: PedidoPlan;
  try {
    pedido = validarPedido(s, cuerpo);
  } catch (error) {
    if (error instanceof PedidoInvalido) return { ok: false, mensaje: error.message };
    throw error;
  }

  const origen = pedido.modo === "pie" ? ubicarPeatonal(s.ctx, pedido.origen.lat, pedido.origen.lon) : ubicar(s.ctx, pedido.origen.lat, pedido.origen.lon);
  const destino = ubicarLugar(s.ctx, pedido.destino);
  const consulta: Consulta = {
    origen,
    destino,
    condiciones: { minuto: 0, lluvia: pedido.lluvia, perfil: pedido.perfil, modo: pedido.modo },
    cerrados: new Set(pedido.cerrados ?? []),
    candidatos: pedido.modo === "auto" ? s.candidatosAuto : pedido.modo === "taxi" ? s.candidatosTaxi : undefined,
    linea: pedido.linea ? s.lineas.get(pedido.linea) : undefined,
  };
  const margen = pedido.margen ?? MARGEN_SIN_HISTORIAL;
  const plan = planificarSalida(s.ctx, consulta, aMinutos(pedido.entrada), margen);

  if (!plan.recomendada) {
    return {
      ok: false,
      mensaje: "No hay ruta: con estas condiciones no existe un camino hasta el destino, o el viaje no cabe en las 2 horas antes de la entrada.",
    };
  }

  // El mismo viaje con cada perfil, en la franja de la salida recomendada: cuánto cuesta ir más seguro.
  const franja = inicioDeFranja(plan.recomendada.salida);
  const perfiles: ComparacionPerfil[] = (["rapida", "segura", "accesible"] as const).flatMap((perfil) => {
    const v = mejorViaje(s.ctx, { ...consulta, condiciones: { ...consulta.condiciones, minuto: franja, perfil } });
    return v ? [{ perfil, minutos: redondear(v.minutos.total, 1), riesgo: redondear(v.riesgo, 2) }] : [];
  });

  return {
    ok: true,
    entrada: pedido.entrada,
    margen,
    recomendada: aRespuesta(s, plan.recomendada),
    habitual: plan.habitual ? aRespuesta(s, plan.habitual) : null,
    aviso: plan.aviso,
    perfiles,
    origenUbicado: coordenadaDe(s, origen),
    destinoUbicado: coordenadaDe(s, destino),
  };
};
