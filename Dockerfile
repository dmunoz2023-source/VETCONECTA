# [M5] Imagen única del backend de VetConecta: API Gateway + 6 microservicios, todos con PM2
# (Diseño de microservicios §14). El panel web no va aquí: se publica aparte como sitio estático.
#
#   docker build -t vetconecta-backend .
#   docker run --rm -p 3000:3000 --env-file <archivo con las variables> vetconecta-backend
#
# Al arrancar, el contenedor prepara las bases de datos (scripts/bootstrap-db.js, solo si están vacías) y
# después inicia los siete procesos. La imagen no trae ningún .env ni secreto: la plataforma entrega las
# variables (JWT_SECRET, INTERNAL_KEY, DB_*, etc.). Solo el gateway escucha hacia afuera, en el PORT de la
# plataforma (3000 si no hay ninguno); los microservicios usan 3001 a 3006 dentro del contenedor.
FROM node:24-slim

ARG SERVICES="api-gateway auth-service clients-pets-service clinical-records-service notifications-service scheduling-service clinic-catalog-service"

WORKDIR /app

# pm2-runtime mantiene el contenedor vivo y reinicia cualquier proceso que caiga (NFR-2).
RUN npm install -g pm2@7.1.2 && npm cache clean --force

# Primero el código que se compila: si solo cambian los scripts de arranque, no se vuelve a instalar ni compilar.
COPY package.json package-lock.json ./
COPY apps ./apps
COPY libs ./libs

# Solo se instalan y compilan los siete servicios del backend (no el panel). `--include-workspace-root` trae las
# dependencias del paquete raíz, donde está el compilador de Nest. Sin NODE_ENV=production todavía, porque el
# build necesita las dependencias de desarrollo; al final se quitan.
RUN set -eux; \
    workspaces=""; \
    for service in $SERVICES; do workspaces="$workspaces --workspace=apps/backend/$service"; done; \
    npm ci --include-workspace-root $workspaces; \
    for service in $SERVICES; do npm run build --workspace=apps/backend/$service; done; \
    npm prune --omit=dev; \
    npm cache clean --force

COPY ecosystem.config.js ./
COPY scripts ./scripts
COPY infra/db ./infra/db

ENV NODE_ENV=production

# El contenedor no corre como administrador.
RUN chown -R node:node /app
USER node

EXPOSE 3000

# `/docs-json` es una ruta pública del gateway (el resto exige JWT), por eso sirve para comprobar que está vivo.
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/docs-json').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Si la preparación de la base falla, el contenedor termina con error y la plataforma lo muestra.
CMD ["sh", "-c", "node scripts/bootstrap-db.js && exec pm2-runtime start ecosystem.config.js"]
