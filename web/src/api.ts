// Llamadas a la API del servidor local. Responsable: Jhonstyn Vega (interfaz).
import type { Mapa, PedidoPlan, RespuestaCampus, RespuestaPlan } from "../../src/compartido/api.ts";

export const pedirMapa = async (): Promise<Mapa> => {
  const respuesta = await fetch("/api/mapa");
  if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status} al pedir el mapa.`);
  return (await respuesta.json()) as Mapa;
};

/** Pide el plan; la señal permite cancelar un pedido anterior cuando el usuario cambia algo. */
export const pedirPlan = async (pedido: PedidoPlan, senal: AbortSignal): Promise<RespuestaPlan> => {
  const respuesta = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pedido),
    signal: senal,
  });
  if (respuesta.status >= 500) return { ok: false, mensaje: "El servidor tuvo un error al calcular. Revisa la consola del servidor." };
  return (await respuesta.json()) as RespuestaPlan;
};

/** Resultados de Puntual Campus (la primera vez el servidor simula; tarda menos de un segundo). */
export const pedirCampus = async (): Promise<RespuestaCampus> => {
  const respuesta = await fetch("/api/campus");
  return (await respuesta.json()) as RespuestaCampus;
};
