import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtPayload } from '../types/jwt-payload.interface';

const ALLOWED_ROLES = ['owner', 'vet', 'reception', 'admin'] as const;

// Lee las cabeceras que manda el Gateway (X-User-Id, X-User-Role, X-Client-Id) y
// arma request.user, para que @CurrentUser() y las otras guardas lo puedan usar.
// Acá no se revisa la firma del JWT, eso ya lo hizo el Gateway (NFR-3).
@Injectable()
export class JwtHeadersGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const userId = request.headers['x-user-id'];
    const role = request.headers['x-user-role'];

    if (typeof userId !== 'string' || userId.trim().length === 0 || typeof role !== 'string') {
      throw new UnauthorizedException('Faltan las cabeceras de autenticacion del Gateway.');
    }

    if (!(ALLOWED_ROLES as readonly string[]).includes(role)) {
      throw new UnauthorizedException('El rol informado por el Gateway no es valido.');
    }

    const emailHeader = request.headers['x-user-email'];
    const clientIdHeader = request.headers['x-client-id'];

    const user: JwtPayload = {
      sub: userId,
      email: typeof emailHeader === 'string' ? emailHeader : '',
      role: role as JwtPayload['role'],
      clientId: typeof clientIdHeader === 'string' && clientIdHeader ? clientIdHeader : undefined,
    };

    request.user = user;
    return true;
  }
}
