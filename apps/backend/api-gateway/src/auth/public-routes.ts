// Rutas publicas exentas de validacion de JWT. Todo lo que no este aqui
// exige un Bearer valido antes de reenviarse al microservicio destino.

import { PROXY_ROUTES_CONFIG } from "../config/proxy.config";

const {
  auth,
  catalog
} = PROXY_ROUTES_CONFIG

export interface PublicRoute {
  method: string;
  path: string;
}

// Coincidencia exacta metodo + path.
export const PUBLIC_ROUTES: PublicRoute[] = [
  { method: 'POST', path: auth.prefix.login },
  { method: 'POST', path: auth.prefix.register },
  { method: 'POST', path: auth.prefix.refresh },
  { method: 'GET', path: catalog.prefix.clinicContact },
];

// Prefijos publicos (Swagger UI y el JSON del contrato): cualquier ruta que empiece asi.
export const PUBLIC_PATH_PREFIXES = ['/docs', '/docs-json'];

// Normaliza el path: quita query string y una eventual barra final.
function normalizePath(url: string): string {
  const path = url.split('?')[0];
  if (path.length > 1 && path.endsWith('/')) {
    return path.slice(0, -1);
  }
  return path;
}

export function isPublicRoute(method: string, url: string): boolean {
  const path = normalizePath(url);
  const upperMethod = method.toUpperCase();

  if (PUBLIC_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return true;
  }

  return PUBLIC_ROUTES.some(
    (route) => route.method === upperMethod && route.path === path,
  );
}
