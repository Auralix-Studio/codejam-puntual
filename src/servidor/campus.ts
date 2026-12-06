// Respuesta de GET /api/campus: simula los dos escenarios con la población simulada, los guarda en
// puntual.db y arma la comparación con las consultas Q4 y Q5.
// Responsable: Alessandro Villogas (campus), con Maricielo Cerrón (datos).
import type { DatabaseSync } from "node:sqlite";
import type { CruceExpuesto, EscenarioCampus, FranjaCampus, RespuestaCampus } from "../compartido/api.ts";
import { abrirBase, aHora, cargarRed, compararEscenarios, guardarEscenario, tramosMasSaturados } from "../datos/datos.ts";
import {
  ESCENARIO_ESCALONADO,
  ESCENARIO_UNICO,
  exposicionEnCruces,
  prepararCampus,
  puntosCriticos,
  saturacionDeTramo,
  simularEscenario,
  type ConfigCampus,
  type RedCampus,
  type ResultadoEscenario,
} from "../nucleo/campus.ts";
import { puntosDeBajada, ubicarLugar } from "../nucleo/contexto.ts";
import { ESTUDIANTES_SIMULADOS, MEZCLA_MODOS } from "../nucleo/parametros.ts";
import { cantidadesPorModo, generarPoblacion, zonasDelSector } from "../nucleo/poblacion.ts";
import type { Servicio } from "./planificador.ts";

const DESTINO_CAMPUS = "Universidad Peruana Los Andes";
const SEMILLA = 2026;
const SATURACION_EN_MAPA = 0.8;
const CRUCES_A_MOSTRAR = 5;
const SIN_NOMBRE = "Calle sin nombre";

const redondear = (x: number, decimales: number): number => Number(x.toFixed(decimales));

const crucesExpuestos = (rc: RedCampus, r: ResultadoEscenario["franjas"][number]): CruceExpuesto[] =>
  exposicionEnCruces(rc, r)
    .slice(0, CRUCES_A_MOSTRAR)
    .map((c) => {
      const [lat, lon] = rc.ctx.red.nodos[c.nodo]!;
      return { lat, lon, peatones: c.peatones, vehiculos: redondear(c.vehiculos, 0), exposicion: redondear(c.exposicion, 0) };
    });

const franjasDe = (bd: DatabaseSync, rc: RedCampus, r: ResultadoEscenario, id: number): FranjaCampus[] =>
  r.franjas.map((f) => {
    const hora = aHora(f.entrada);
    const mapa: [number, number][] = [];
    rc.arcosDeTramo.forEach((arcos, t) => {
      if (arcos.length === 0) return;
      const s = saturacionDeTramo(rc, f, t);
      if (s >= SATURACION_EN_MAPA) mapa.push([t, redondear(s, 2)]);
    });
    return {
      hora,
      estudiantes: f.estudiantes,
      asignados: f.asignados,
      sinRuta: f.sinRuta,
      minutosPerdidos: redondear(f.minutosPerdidos, 1),
      exposicion: redondear(exposicionEnCruces(rc, f).reduce((s, c) => s + c.exposicion, 0), 0),
      saturados: tramosMasSaturados(bd, id, hora).map((t) => ({
        id: t.id,
        nombre: t.nombre || SIN_NOMBRE,
        saturacion: t.saturacion,
        volumen: redondear(t.volumen, 0),
      })),
      mapa,
      cruces: crucesExpuestos(rc, f),
    };
  });

/** Crea la función que responde /api/campus; el cálculo se hace la primera vez y se guarda. */
export const crearCampus = (servicio: Servicio, rutaBd?: string): (() => RespuestaCampus) => {
  let respuesta: RespuestaCampus | null = null;
  return () => (respuesta ??= calcularCampus(servicio, rutaBd));
};

const calcularCampus = (servicio: Servicio, rutaBd?: string): RespuestaCampus => {
  const inicio = performance.now();
  const { ctx } = servicio;
  if (!servicio.destinos.includes(DESTINO_CAMPUS)) return { ok: false, mensaje: `La red no tiene el destino ${DESTINO_CAMPUS}.` };
  const destino = ubicarLugar(ctx, DESTINO_CAMPUS);
  const rc = prepararCampus(ctx);
  const zonas = zonasDelSector(ctx);
  const poblacion = generarPoblacion(ctx, zonas, destino, { semilla: SEMILLA });
  const config: ConfigCampus = {
    destino,
    candidatosTaxi: servicio.candidatosTaxi,
    candidatosAuto: servicio.candidatosAuto,
    paraderosCombi: puntosDeBajada(ctx, ["paradero"]),
  };

  const bd = abrirBase(rutaBd);
  try {
    cargarRed(bd, rc);
    const resultados = [ESCENARIO_UNICO, ESCENARIO_ESCALONADO].map((escenario) => {
      const r = simularEscenario(rc, poblacion, escenario, config);
      return { r, id: guardarEscenario(bd, rc, r, poblacion.length) };
    });
    const q5 = new Map(compararEscenarios(bd).map((fila) => [fila.nombre, fila]));
    const escenarios: EscenarioCampus[] = resultados.map(({ r, id }) => ({
      nombre: r.escenario.nombre,
      descripcion: r.escenario.descripcion,
      minutosPerdidos: q5.get(r.escenario.nombre)!.minutos_perdidos,
      exposicion: q5.get(r.escenario.nombre)!.exposicion,
      franjas: franjasDe(bd, rc, r, id),
    }));
    const criticos = puntosCriticos(rc, resultados[0]!.r.franjas[0]!, config).map((p) => ({
      tramo: p.tramo,
      nombre: ctx.red.tramos[p.tramo]!.nombre || SIN_NOMBRE,
      usuarios: p.usuarios,
      saturacion: redondear(p.saturacion, 2),
      minutosTotales: redondear(p.minutosTotales, 1),
      aumentoPorAfectado: redondear(p.aumentoPorAfectado, 2),
      sinRuta: p.sinRuta,
    }));
    return {
      ok: true,
      destino: DESTINO_CAMPUS,
      poblacion: {
        simulada: true,
        estudiantes: ESTUDIANTES_SIMULADOS,
        mezcla: cantidadesPorModo(ESTUDIANTES_SIMULADOS, MEZCLA_MODOS),
        zonas: zonas.length,
        semilla: SEMILLA,
      },
      escenarios,
      criticos,
      milisegundos: Math.round(performance.now() - inicio),
    };
  } finally {
    bd.close();
  }
};
