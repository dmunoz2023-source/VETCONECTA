import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { LoginDTO } from '../dto/login.dto';
import { LogoutDto } from '../dto/logout.dto';
import { RefreshTokenDto } from '../dto/refresh-token.dto';
import { RegisterDTO } from '../dto/register.dto';
import { AuthService } from '../services/auth.service';
import { ERROR_RESPONSE_SCHEMA } from '@app/shared/swagger/error-response.schema';
import {
  LOGIN_EXAMPLE,
  LOGOUT_EXAMPLE,
  PASSWORD_CHANGED_EXAMPLE,
  REFRESH_EXAMPLE,
  REGISTER_EXAMPLE,
} from '../../../swagger/examples';

@ApiTags('auth')
@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Registrar un dueño',
    description: 'Público. Registra un dueño con rol owner (FR-1) usando hash bcrypt coste 12.',
  })
  @ApiCreatedResponse({ description: 'Dueño registrado exitosamente (sin la contraseña).', schema: { example: REGISTER_EXAMPLE } })
  @ApiBadRequestResponse({ description: 'Cuerpo mal formado o campos inválidos.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos de registro.' })
  @ApiConflictResponse({ description: 'CONFLICT: el correo ya está registrado.', schema: ERROR_RESPONSE_SCHEMA })
  async register(@Body() registerDto: RegisterDTO) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Iniciar sesión',
    description:
      'Público. Sirve tanto a dueños como a personal clínico (FR-1, FR-13, BR-14). `identifier` es el correo o el RUT. ' +
      'Emite accessToken (15m) y refreshToken (7d).',
  })
  @ApiOkResponse({ description: 'Sesión iniciada correctamente.', schema: { example: LOGIN_EXAMPLE } })
  @ApiBadRequestResponse({ description: 'Cuerpo mal formado o campos inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Credenciales inválidas.' })
  @ApiTooManyRequestsResponse({ description: 'Límite de intentos de login excedido.' })
  async login(@Body() loginDto: LoginDTO, @Req() req?: Request) {
    const rawUa = req?.headers?.['user-agent'];
    const userAgent = Array.isArray(rawUa) ? rawUa[0] : rawUa;
    return this.authService.login(loginDto, userAgent);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Renovar access token',
    description:
      'Público. Rota el refresh token (un solo uso) y entrega un nuevo par accessToken + refreshToken.',
  })
  @ApiOkResponse({ description: 'Tokens renovados correctamente.', schema: { example: REFRESH_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'Refresh token inválido, revocado o expirado.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiadas solicitudes de refresh.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: falta el refreshToken.', schema: ERROR_RESPONSE_SCHEMA })
  async refresh(@Body() dto: RefreshTokenDto, @Req() req?: Request) {
    const rawUa = req?.headers?.['user-agent'];
    const userAgent = Array.isArray(rawUa) ? rawUa[0] : rawUa;
    return this.authService.refresh(dto.refreshToken, userAgent);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cerrar sesión',
    description: 'Todos los roles. Revoca el refresh token indicado o todas las sesiones del usuario.',
  })
  @ApiOkResponse({ description: 'Sesión cerrada correctamente.', schema: { example: LOGOUT_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'Falta el token o venció.' })
  async logout(@CurrentUser() user: JwtPayload, @Body() dto?: LogoutDto) {
    return this.authService.logout(user.sub, dto?.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Obtener el usuario autenticado',
    description:
      'Todos los roles. Devuelve id, correo, rol y clientId (solo si es owner) del usuario que ' +
      'hace la petición (FR-1).',
  })
  @ApiOkResponse({
    description: 'Datos del usuario autenticado.',
    schema: {
      example: {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        email: 'dueno@vetconecta.cl',
        rol: 'owner',
        clientId: '22222222-2222-2222-2222-222222222222',
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Falta el token o venció.' })
  async getProfile(@CurrentUser() user: JwtPayload) {
    return {
      id: user.sub,
      email: user.email,
      rol: user.role,
      clientId: user.clientId,
    };
  }

  @Patch('password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cambiar contraseña',
    description: 'Todos los roles. Actualiza la contraseña con bcrypt (coste 12) y revoca sesiones activas.',
  })
  @ApiOkResponse({ description: 'Contraseña actualizada correctamente.', schema: { example: PASSWORD_CHANGED_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'Token inválido o contraseña actual incorrecta.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: la nueva contraseña debe tener entre 6 y 72 caracteres.', schema: ERROR_RESPONSE_SCHEMA })
  async changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(
      user.sub,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Suspender un usuario',
    description:
      'Solo admin (BR-14). Baja lógica: pone la cuenta en estado suspendido sin borrarla, ' +
      'revoca sus sesiones activas y la cuenta deja de poder iniciar sesión. Es idempotente. ' +
      'Un admin no puede suspender su propia cuenta.',
  })
  @ApiParam({ name: 'id', description: 'Id (uuid) del usuario a suspender.' })
  @ApiNoContentResponse({ description: 'Cuenta suspendida.' })
  @ApiUnauthorizedResponse({ description: 'Falta el token o venció.' })
  @ApiForbiddenResponse({ description: 'El rol no es admin, o intenta suspender su propia cuenta.' })
  @ApiNotFoundResponse({ description: 'No existe un usuario con ese id.' })
  async suspendUser(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<void> {
    await this.authService.suspendUser(id, user.sub);
  }
}
