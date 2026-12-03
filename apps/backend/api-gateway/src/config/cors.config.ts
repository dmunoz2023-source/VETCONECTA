import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { HEADERS_PROXY_CONFIG } from './headers.proxy.config';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function resolveAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  // CORS_ORIGIN es obligatoria: Joi la valida al arrancar el gateway, por eso no hay respaldos.
  const normalized = (env.CORS_ORIGIN ?? '')
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => origin.length > 0 && origin !== '*');

  return Array.from(new Set(normalized));
}

export function buildCorsOptions(env: NodeJS.ProcessEnv = process.env): CorsOptions {
  const allowedOrigins = new Set(resolveAllowedOrigins(env));

  return {
    origin: (requestOrigin, callback) => {
      if (!requestOrigin) {
        callback(null, true);
        return;
      }
      callback(null, allowedOrigins.has(normalizeOrigin(requestOrigin)));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', HEADERS_PROXY_CONFIG.requestId],
    exposedHeaders: [HEADERS_PROXY_CONFIG.requestId, 'X-Total-Count'],
    credentials: true,
  };
}
