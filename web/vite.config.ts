// Configuración de Vite para la página web de Puntual.
//   npm run dev:web    servidor de desarrollo (la API debe estar corriendo con npm start)
//   npm run construir  genera web/dist, que entrega el servidor local
// Dos páginas: la portada (/) y la app (/app/).
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: { input: { portada: resolve(import.meta.dirname, "index.html"), app: resolve(import.meta.dirname, "app/index.html") } },
  },
  server: { proxy: { "/api": "http://localhost:3000" } },
});
