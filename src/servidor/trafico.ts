// Tráfico ESTIMADO por el modelo (no en vivo): cuánto más lento va un vehículo en avenidas y calles
// locales a una hora dada, con los factores de hora punta F_h y de lluvia F_c del informe.
// La app lo usa para pintar las avenidas en verde, ámbar o rojo. Responsable: Alessandro Villogas.
import { esHoraPunta } from "../nucleo/costos.ts";
import { FACTOR_LLUVIA, FACTOR_PUNTA, HORAS_PUNTA, type Lluvia } from "../nucleo/parametros.ts";

export type RespuestaTrafico =
  | {
      ok: true;
      hora: string;
      horaPunta: boolean;
      /** Franja de hora punta que incluye la hora («06:30–08:15»), o null. */
      franja: string | null;
      /** Multiplicador del tiempo de viaje en vehículo: 1 = flujo libre. */
      factores: { principal: number; local: number };
    }
  | { ok: false; mensaje: string };

const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export const traficoEstimado = (hora: string, lluvia: string): RespuestaTrafico => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { ok: false, mensaje: "La hora debe tener el formato hh:mm." };
  if (!(lluvia in FACTOR_LLUVIA)) return { ok: false, mensaje: "La lluvia debe ser sin, ligera o intensa." };
  const [h, m] = hora.split(":").map(Number) as [number, number];
  const minuto = h * 60 + m;
  const punta = esHoraPunta(minuto);
  const franja = HORAS_PUNTA.find(([i, f]) => minuto >= i && minuto < f);
  const fc = FACTOR_LLUVIA[lluvia as Lluvia].vehiculo;
  const redondear = (x: number): number => Math.round(x * 100) / 100;
  return {
    ok: true,
    hora,
    horaPunta: punta,
    franja: franja ? `${hhmm(franja[0])}–${hhmm(franja[1])}` : null,
    factores: {
      principal: redondear((punta ? FACTOR_PUNTA.principal : 1) * fc),
      local: redondear((punta ? FACTOR_PUNTA.local : 1) * fc),
    },
  };
};
