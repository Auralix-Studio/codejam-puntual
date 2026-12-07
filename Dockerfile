# Servidor de Puntual para producción (Azure Container Apps). Construye la web y ejecuta el servidor
# TypeScript con Node 22 (sin compilar: Node ejecuta TypeScript directamente).
FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY web ./web
RUN npm run construir

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PUERTO=3000
COPY package.json ./
COPY src ./src
COPY datos/red.json ./datos/red.json
COPY --from=web /app/web/dist ./web/dist
RUN chown node:node datos   # el servidor escribe ahí puntual.db
EXPOSE 3000
USER node
CMD ["node", "--disable-warning=ExperimentalWarning", "src/servidor/servidor.ts"]
