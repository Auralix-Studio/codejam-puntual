// Servidor HTTP local de Puntual: expone la API y entrega la página web.
// Responsable: Alessandro Villogas (servidor).
//
// Ejecutar desde la raíz:   npm start        (antes, una vez: npm run construir)
// Se abre en la laptop con http://localhost:3000 y, en la misma red Wi-Fi, desde el celular con
// la dirección que se muestra al iniciar. No necesita internet.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { prepararRed } from "../nucleo/contexto.ts";
import { leerRed } from "../nucleo/red.ts";
import { crearCampus } from "./campus.ts";
import { climaPara } from "./clima.ts";
import { traficoEstimado } from "./trafico.ts";
import { cargarLineas } from "./lineas.ts";
import { construirMapa, crearServicio, responderPlan, type Servicio } from "./planificador.ts";

const RAIZ = path.resolve(import.meta.dirname, "..", "..");
const CARPETA_WEB = path.join(RAIZ, "web", "dist");
const LIMITE_CUERPO = 100_000; // bytes

const TIPOS: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

// La app Puntual (Flutter) también puede ejecutarse como página web desde otra dirección: se permite
// leer la API desde cualquier origen. La API solo calcula; no guarda ni devuelve datos personales.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;

const enviar = (res: http.ServerResponse, req: http.IncomingMessage, estado: number, tipo: string, cuerpo: string | Buffer): void => {
  const aceptaGzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
  const datos = aceptaGzip ? zlib.gzipSync(cuerpo) : Buffer.from(cuerpo);
  res.writeHead(estado, {
    "Content-Type": tipo,
    "Content-Length": datos.length,
    "Cache-Control": "no-store",
    ...CORS,
    ...(aceptaGzip ? { "Content-Encoding": "gzip" } : {}),
  });
  res.end(datos);
};

const enviarJson = (res: http.ServerResponse, req: http.IncomingMessage, estado: number, valor: unknown): void =>
  enviar(res, req, estado, TIPOS[".json"]!, JSON.stringify(valor));

const leerCuerpo = (req: http.IncomingMessage): Promise<string> =>
  new Promise((resolver, rechazar) => {
    let total = 0;
    const partes: Buffer[] = [];
    req.on("data", (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CUERPO) {
        rechazar(new Error("Pedido demasiado grande"));
        req.destroy();
      } else partes.push(parte);
    });
    req.on("end", () => resolver(Buffer.concat(partes).toString("utf8")));
    req.on("error", rechazar);
  });

/** Entrega un archivo de web/dist (la portada en / y la app en /app/); impide salir de esa carpeta. */
const enviarArchivo = (res: http.ServerResponse, req: http.IncomingMessage, ruta: string): void => {
  if (ruta === "/app") {
    res.writeHead(301, { Location: "/app/" }).end();
    return;
  }
  const relativa = decodeURIComponent(ruta.endsWith("/") ? ruta + "index.html" : ruta);
  const archivo = path.resolve(CARPETA_WEB, "." + relativa);
  if (!archivo.startsWith(CARPETA_WEB + path.sep) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) {
    if (!fs.existsSync(path.join(CARPETA_WEB, "index.html"))) {
      enviar(res, req, 503, "text/plain; charset=utf-8", "Falta construir la página web: ejecuta npm run construir");
    } else enviar(res, req, 404, "text/plain; charset=utf-8", "No encontrado");
    return;
  }
  enviar(res, req, 200, TIPOS[path.extname(archivo)] ?? "application/octet-stream", fs.readFileSync(archivo));
};

/** @param rutaBd base SQLite para los resultados de Campus (por defecto datos/puntual.db; ":memory:" en pruebas) */
export const crearServidor = (servicio: Servicio, rutaBd?: string): http.Server => {
  const mapa = JSON.stringify(construirMapa(servicio));
  const campus = crearCampus(servicio, rutaBd);
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      if (req.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
        res.writeHead(204, CORS).end(); // consulta previa del navegador antes de un POST con JSON
      } else if (req.method === "GET" && url.pathname === "/api/mapa") {
        enviar(res, req, 200, TIPOS[".json"]!, mapa);
      } else if (req.method === "POST" && url.pathname === "/api/plan") {
        let cuerpo: unknown;
        try {
          cuerpo = JSON.parse(await leerCuerpo(req));
        } catch {
          enviarJson(res, req, 400, { ok: false, mensaje: "El pedido no es un JSON válido." });
          return;
        }
        const respuesta = responderPlan(servicio, cuerpo);
        enviarJson(res, req, respuesta.ok || respuesta.mensaje.startsWith("No hay ruta") ? 200 : 400, respuesta);
      } else if (req.method === "GET" && url.pathname === "/api/clima") {
        const respuesta = await climaPara(url.searchParams.get("hora") ?? "");
        enviarJson(res, req, respuesta.ok ? 200 : 400, respuesta);
      } else if (req.method === "GET" && url.pathname === "/api/trafico") {
        const respuesta = traficoEstimado(url.searchParams.get("hora") ?? "", url.searchParams.get("lluvia") ?? "sin");
        enviarJson(res, req, respuesta.ok ? 200 : 400, respuesta);
      } else if (req.method === "GET" && url.pathname === "/api/campus") {
        const respuesta = campus();
        enviarJson(res, req, respuesta.ok ? 200 : 500, respuesta);
      } else if (req.method === "GET" && !url.pathname.startsWith("/api/")) {
        enviarArchivo(res, req, url.pathname);
      } else {
        enviarJson(res, req, 404, { ok: false, mensaje: "Ruta de la API desconocida." });
      }
    } catch (error) {
      console.error(error);
      enviarJson(res, req, 500, { ok: false, mensaje: "Error interno del servidor." });
    }
  });
};

/** Direcciones IPv4 de la laptop en la red local, para abrir Puntual desde el celular. */
const direccionesLocales = (): string[] =>
  Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);

const iniciar = (): void => {
  const inicio = performance.now();
  const ctx = prepararRed(leerRed(path.join(RAIZ, "datos", "red.json")));
  const lineas = cargarLineas(ctx, path.join(RAIZ, "datos", "lineas_combi.json"));
  const servicio = crearServicio(ctx, lineas);
  const puerto = Number(process.env.PUERTO ?? 3000);
  crearServidor(servicio).listen(puerto, "0.0.0.0", () => {
    console.log(`Puntual listo en ${(performance.now() - inicio).toFixed(0)} ms (${ctx.red.nodos.length} nodos, ${lineas.size} líneas de combi)`);
    console.log(`  En esta laptop:  http://localhost:${puerto}`);
    for (const ip of direccionesLocales()) console.log(`  Desde el celular (misma Wi-Fi):  http://${ip}:${puerto}`);
  });
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) iniciar();
