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
    const internalKey = request.headers['x-internal-key'];
    const expectedSecret = process.env.INTERNAL_API_KEY || process.env.INTERNAL_KEY;

    if (
      typeof internalKey !== 'string' ||
      !expectedSecret ||
      !this.matches(internalKey, expectedSecret)
    ) {
      throw new UnauthorizedException(
        'Acceso denegado: cabecera interna invalida o no proporcionada.',
      );
    }

    return true;
  }

  private matches(received: string, expected: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}