# [M5] Imagen del panel web de VetConecta: el sitio de Vite compilado y servido por nginx.
# Se construye desde la raíz del repositorio (el lockfile está ahí):
#
#   docker build -f apps/frontend/Dockerfile --build-arg VITE_API_URL=https://<URL de la API> -t vetconecta-frontend .
#   docker run --rm -p 8080:8080 vetconecta-frontend
#
# VITE_API_URL se incorpora al código al compilar (no se puede cambiar al ejecutar), así que cada imagen
# queda atada a una URL de la API. Escucha en el puerto 8080 y funciona con el sistema de archivos de solo
# lectura de Kubero: la imagen de nginx sin privilegios guarda sus archivos temporales en /tmp.
FROM node:24-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps ./apps
COPY libs ./libs

# Solo se instala el panel (más el paquete raíz, que trae dependencias que el panel usa).
RUN npm ci --include-workspace-root --workspace=apps/frontend

# Sin la URL, el panel apuntaría a http://localhost:3000 y fallaría en silencio en producción.
ARG VITE_API_URL
RUN test -n "$VITE_API_URL" || { echo "ERROR: falta --build-arg VITE_API_URL=https://<URL de la API>" >&2; exit 1; }
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build --workspace=apps/frontend

FROM nginxinc/nginx-unprivileged:stable-alpine

COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html

EXPOSE 8080
