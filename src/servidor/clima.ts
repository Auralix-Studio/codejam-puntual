// Pronóstico de lluvia para la hora del viaje, desde Open-Meteo (gratuito, sin clave, CC BY 4.0).
// La app lo usa para elegir sola el factor de lluvia F_c (sin, ligera o intensa); la persona puede
// cambiarlo a mano. Responsable: Alessandro Villogas (servidor).
import type { Lluvia } from "../nucleo/parametros.ts";

/** Centro del área del mapa (Huancayo). */
const LAT = -12.065;
const LON = -75.205;
const ZONA = "America/Lima"; // UTC−5 todo el año (Perú no cambia de hora)
const VIGENCIA_MS = 30 * 60 * 1000; // el pronóstico se vuelve a pedir cada 30 minutos

/**
 * Intensidad de lluvia en mm por hora → nivel del modelo. Umbrales de la clasificación usual de
 * intensidad de lluvia: menos de 0,2 mm/h se trata como sin lluvia; hasta 2,5 mm/h, ligera.
 */
export const clasificarLluvia = (mm: number): Lluvia => (mm < 0.2 ? "sin" : mm < 2.5 ? "ligera" : "intensa");

/** Fecha y hora («2026-12-07T07:00») de la próxima vez que llega la hora hh:mm en Huancayo. */
export const proximaHora = (hhmm: string, ahora: Date): string => {
  const local = new Date(ahora.getTime() - 5 * 3600 * 1000); // reloj de Lima expresado en UTC
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  const cuando = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), h, 0));
  if (h * 60 + m < local.getUTCHours() * 60 + local.getUTCMinutes()) cuando.setUTCDate(cuando.getUTCDate() + 1);
  return cuando.toISOString().slice(0, 13) + ":00";
};

export type RespuestaClima =
  | { ok: true; hora: string; mm: number; lluvia: Lluvia; fuente: string }
  | { ok: false; mensaje: string };

type Pronostico = { horas: string[]; mm: number[]; pedido: number };
let cache: Pronostico | null = null;

const pedirPronostico = async (): Promise<Pronostico> => {
  if (cache && Date.now() - cache.pedido < VIGENCIA_MS) return cache;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
    `&hourly=precipitation&timezone=${encodeURIComponent(ZONA)}&forecast_days=3`;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Open-Meteo respondió ${r.status}`);
  const j = (await r.json()) as { hourly: { time: string[]; precipitation: number[] } };
  cache = { horas: j.hourly.time, mm: j.hourly.precipitation, pedido: Date.now() };
  return cache;
};

/** Lluvia prevista para la hora de entrada (hh:mm), la próxima vez que llegue. */
export const climaPara = async (hhmm: string, ahora = new Date()): Promise<RespuestaClima> => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return { ok: false, mensaje: "La hora debe tener el formato hh:mm." };
  try {
    const p = await pedirPronostico();
    const hora = proximaHora(hhmm, ahora);
    const i = p.horas.indexOf(hora);
    if (i < 0) return { ok: false, mensaje: "No hay pronóstico para esa hora." };
    const mm = p.mm[i] ?? 0;
    return { ok: true, hora, mm, lluvia: clasificarLluvia(mm), fuente: "Open-Meteo" };
  } catch {
    return { ok: false, mensaje: "No se pudo consultar el pronóstico del clima." };
  }
};
