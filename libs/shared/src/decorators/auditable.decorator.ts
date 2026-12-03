import { createParamDecorator, ExecutionContext } from '@nestjs/common';

interface RequestLike {
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

/**
 * [K4] IP del cliente para la auditoría. El gateway reenvía X-Forwarded-For; se toma la primera
 * dirección. Es un dato informativo: el cliente puede anteponer valores a esa cabecera.
 */
export function clientIpFrom(request: RequestLike): string | null {
  const header = request.headers['x-forwarded-for'];
  const forwarded = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim();
  return (forwarded || request.socket?.remoteAddress || null)?.slice(0, 64) ?? null;
}

/**
 * [K4] Marca el parámetro de una acción auditada (BR-9) y entrega la IP del cliente. El usuario y
 * su rol vienen de @CurrentUser(); el registro se escribe dentro de la transacción de la acción.
 */
export const Auditable = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  clientIpFrom(context.switchToHttp().getRequest()),
);
