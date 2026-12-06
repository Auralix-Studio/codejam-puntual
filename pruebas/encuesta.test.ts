// Casos E1–E4: resumen de la encuesta (versiones 1 y 2 del formulario). Las respuestas son INVENTADAS para probar el código;
// no son respuestas reales de estudiantes.
import { describe, expect, test } from "vitest";
import { leerCsv, minutosDeHora, resumirEncuesta } from "../src/datos/encuesta.ts";

const CABECERA = [
  "Marca temporal",
  "1. ¿Aceptas participar y que tus respuestas se usen, sin identificarte, para este proyecto?",
  "2. ¿En qué facultad estudias?",
  "3a. ¿En qué distrito comienza tu viaje?",
  "3b. ¿Qué barrio, urbanización o referencia cercana? (no escribas tu dirección)",
  "4. ¿A qué hora empieza tu primera clase la mayoría de días?",
  "5. ¿Cómo llegas normalmente?",
  "6a. Si usas combi, bus o colectivo: ¿cómo lo reconoces?",
  "7a. ¿A qué hora sales normalmente de tu casa?",
  "7b. ¿Cuántos minutos tardas normalmente?",
  "8. En las últimas dos semanas, ¿cuántas veces llegaste tarde a tu primera clase?",
  "9a. ¿Bajas en la puerta de la universidad o antes?",
  "11a. ¿Usarías una recomendación de hora de salida?",
  "11b. ¿Aceptarías cambiar tu hora de entrada en 15 minutos si eso reduce la congestión?",
  "4b. ¿Cuántos días a la semana vas a la Ciudad Universitaria?",
];
const fila = (...c: string[]): string => c.map((x) => (/[",\n]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x)).join(",");
const csv = (...filas: string[][]): string => [fila(...CABECERA), ...filas.map((f) => fila(...f))].join("\r\n");

const R = [
  ["1/12/2026 8:00:00", "Sí", "Ingeniería", "Chilca", "cerca del mercado, Chilca", "7:00:00", "Colectivo", "el «4», empresa X", "6:20:00", "35", "1", "Antes, y camino el resto", "Sí", "Depende", "5"],
  ["1/12/2026 8:05:00", "Sí", "Ingeniería", "El Tambo", "", "7:00:00", "Combi o bus", "", "6:30:00", "30", "Ninguna", "En la puerta", "Sí", "Sí", "5"],
  ["1/12/2026 8:10:00", "Sí", "Derecho y Ciencias Políticas", "Huancayo", "", "8:00:00", "Taxi", "", "7:35:00", "20", "Ninguna", "En la puerta", "Tal vez", "No", ""],
  ["1/12/2026 8:20:00", "Sí", "Educación y Ciencias Humanas", "Chilca", "", "7:00:00 a. m.", "A pie", "", "6:40 a. m.", "15", "2", "Llego a pie", "Sí", "Sí", "4"],
  ["1/12/2026 8:30:00", "Sí", "Ingeniería", "El Tambo", "", "07:00", "Moto", "", "06:45", "12", "3 o 4", "Antes, y camino el resto", "No", "Depende", "6"],
  ["1/12/2026 8:40:00", "Sí", "Medicina Humana", "Chilca", "", "7:00:00", "Bicicleta", "", "6:30:00", "25", "Ninguna", "En la puerta", "Sí", "Sí", "5"],
  ["1/12/2026 8:50:00", "No", "", "", "", "", "", "", "", "", "", "", "", "", ""],
];

describe("Encuesta", () => {
  test("E1 lee CSV con comas y comillas dentro de una respuesta, y horas en varios formatos", () => {
    expect(leerCsv('a,"b, c","d ""e"""\r\n1,2,3\n')).toEqual([["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
    expect([minutosDeHora("7:00:00"), minutosDeHora("07:30"), minutosDeHora("7:30 p. m."), minutosDeHora("12:10 a. m."), minutosDeHora("hoy")]).toEqual([
      420, 450, 1170, 10, null,
    ]);
  });

  test("E2 resume solo a quienes aceptaron, con los totales calculados a mano", () => {
    const r = resumirEncuesta(csv(...R));
    expect([r.respuestas, r.validas, r.suficiente]).toEqual([7, 6, true]);
    expect(r.modos.find((m) => m.modo === "Colectivo")).toEqual({ modo: "Colectivo", n: 1, pct: 17 });
    expect(r.modos.find((m) => m.modo === "Otro")?.n).toBe(1); // bicicleta
    // Campus: colectivo con el taxi (es un auto); moto con el auto; «Otro» no entra.
    // 5 respuestas: 1 combi, 2 taxi (colectivo y taxi), 1 auto, 1 pie.
    expect(r.version).toBe(1);
    expect(r.modosCampus).toEqual({ pie: 0.2, combi: 0.2, taxi: 0.4, auto: 0.2 });
    expect(r.entradas[0]).toEqual({ hora: "07:00", n: 5, pct: 83 });
    expect(r.salidaMediana).toBe("06:35"); // 6:20 6:30 6:30 6:40 6:45 7:35
    expect(r.minutosMediana).toBe(22.5); // 12 15 20 25 30 35
    expect(r.tardePct).toBe(50); // 3 de 6
    expect(r.bajanAntesPct).toBe(40); // 2 de 5 (sin quien llega a pie)
    expect(r.usariaPct).toBe(67);
    expect(r.escalonado).toEqual({ si: 50, depende: 33, no: 17 });
    expect(r.distritos[0]).toEqual({ distrito: "Chilca", n: 3 });
    expect(r.diasMediana).toBe(5);
  });

  test("E3 con pocas respuestas no da porcentajes por mostrar, y rechaza un CSV ajeno", () => {
    expect(resumirEncuesta(csv(R[0]!, R[1]!)).suficiente).toBe(false);
    expect(() => resumirEncuesta("nombre,edad\nAna,20\n")).toThrow(/columnas/);
  });

  test("E4 versión 2: excluye menores y a quien no tiene clases presenciales, y lee la escala de 1 a 5", () => {
    const cab = [
      "Marca temporal", "1. ¿Aceptas participar?", "2. ¿Qué edad tienes?", "3. ¿Tienes clases presenciales en la Ciudad Universitaria?",
      "7. ¿En qué distrito empieza tu viaje?", "9. ¿Cuántos días a la semana vas?", "10. ¿A qué hora empieza tu primera clase el día que entras más temprano?",
      "13. ¿Cuál es tu medio principal?", "17. ¿Cuántos vehículos tomas en total?", "19. Ese día, ¿a qué hora sales de tu casa?",
      "20. ¿Cuántos minutos dura el viaje?", "23. ¿Dónde bajas del vehículo?", "26. ¿Cuántas veces llegaste tarde?", "27. Causa principal",
      "28. Riesgo de atropello", "32. ¿Tienes internet móvil?", "33. ¿Qué tan probable es que la uses?", "34. ¿Cómo te afectaría?",
    ];
    const f = (...c: string[]): string => c.map((x) => (/[",]/.test(x) ? `"${x}"` : x)).join(",");
    const filas = [
      ["t", "Sí, acepto", "18 a 20", "Sí", "Chilca", "5", "7:00:00", "Colectivo", "1", "6:20:00", "35", "Antes, y camino el resto", "1", "Tráfico", "5", "Siempre", "5", "No me afectaría"],
      ["t", "Sí, acepto", "21 a 24", "Sí", "El Tambo", "5", "7:00:00", "Combi", "2", "6:15:00", "40", "En una puerta de la universidad", "Ninguna", "", "2", "A veces", "4", "Me perjudicaría"],
      ["t", "Sí, acepto", "18 a 20", "Sí", "Huancayo", "4", "8:00:00", "Mototaxi", "1", "7:40:00", "15", "En una puerta de la universidad", "2", "Lluvia", "4", "Siempre", "3", "Me beneficiaría"],
      ["t", "Sí, acepto", "25 a 29", "Sí", "Chilca", "6", "7:00:00", "A pie todo el camino", "", "6:40:00", "18", "Llego a pie todo el camino", "Ninguna", "", "3", "No", "2", "No me afectaría"],
      ["t", "Sí, acepto", "18 a 20", "Sí", "Chilca", "5", "7:00:00", "Me llevan en auto", "1", "6:35:00", "20", "En una puerta de la universidad", "1", "Tráfico", "1", "Siempre", "5", "No sé"],
      ["t", "Sí, acepto", "Menos de 18", "Sí", "Chilca", "5", "7:00:00", "Combi", "1", "6:20:00", "30", "", "", "", "", "", "", ""],
      ["t", "Sí, acepto", "18 a 20", "No", "", "", "", "Taxi", "", "", "", "", "", "", "", "", "", ""],
    ];
    const r = resumirEncuesta([f(...cab), ...filas.map((x) => f(...x))].join("\n"));
    expect([r.version, r.respuestas, r.validas, r.fueraDeAlcance, r.suficiente]).toEqual([2, 7, 5, 2, true]);
    expect(r.modosCampus).toEqual({ pie: 0.2, combi: 0.2, taxi: 0.4, auto: 0.2 }); // colectivo y mototaxi con el taxi
    expect(r.usariaPct).toBe(60); // 5, 4 y 5 de 5, 4, 3, 2, 5
    expect(r.efectoEscalonado).toEqual({ beneficia: 20, noAfecta: 40, perjudica: 20, noSabe: 20 });
    expect(r.tardePct).toBe(60);
    expect(r.causasTardanza[0]).toEqual({ causa: "Tráfico", pct: 67 });
    expect(r.riesgoCrucePct).toBe(40); // 5, 2, 4, 3, 1 → 4 o más: 2 de 5
    expect(r.internetSiemprePct).toBe(60);
    expect(r.variosVehiculosPct).toBe(25);
    expect(r.bajanAntesPct).toBe(25);
    expect(r.minutosMediana).toBe(20);
  });
});
