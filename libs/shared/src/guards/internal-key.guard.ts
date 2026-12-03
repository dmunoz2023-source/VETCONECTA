import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

@Injectable()
export class InternalKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const provided = request.headers['x-internal-key'];
    // INTERNAL_KEY ya fue validada por Joi al arrancar el servicio.
    const expected = process.env.INTERNAL_KEY ?? '';

    if (typeof provided !== 'string' || !expected || !this.matches(provided, expected)) {
      throw new UnauthorizedException(
        'Acceso denegado: cabecera interna inválida o no proporcionada.',
      );
    }
    return true;
  }

  /** Comparación en tiempo constante para no filtrar la clave por temporización. */
  private matches(received: string, expected: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
