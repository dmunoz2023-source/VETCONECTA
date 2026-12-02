import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { HEADERS_PROXY_CONFIG } from './headers.proxy.config';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function resolveAllowedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const rawList = env.CORS_ORIGIN
    ? env.CORS_ORIGIN.split(',')
    : [
        env.PANEL_URL || env.FRONTEND_WEB_ORIGIN_URL || 'http://localhost:5173',
        env.FRONTEND_MOBILE_ORIGIN_URL || env.FRONTEND_MOVILE_ORIGIN_URL || 'http://127.0.0.1:5173',
      ];

  const normalized = rawList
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
