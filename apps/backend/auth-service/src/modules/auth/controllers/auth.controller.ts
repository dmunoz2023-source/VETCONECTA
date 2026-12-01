import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { LoginDTO } from '../dto/login.dto';
import { RegisterDTO } from '../dto/register.dto';
import { RefreshTokenDto } from '../dto/refresh-token.dto';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { AuthService } from '../services/auth.service';

@ApiTags('auth')
@Controller('v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Registrar un dueño',
    description: 'Público. Registra un dueño con rol owner (FR-1).',
  })
  @ApiCreatedResponse({ description: 'Usuario registrado exitosamente.' })
  @ApiBadRequestResponse({ description: 'Cuerpo mal formado o campos inválidos.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos. Intente más tarde.' })
  async register(@Body() registerDto: RegisterDTO) {
    return await this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Iniciar sesión',
    description:
      'Público. Sirve tanto a dueños como a personal clínico (FR-1, FR-13, BR-14). ' +
      'Retorna accessToken (15m) y refreshToken (7d).',
  })
  @ApiOkResponse({ description: 'Sesión iniciada correctamente.' })
  @ApiBadRequestResponse({ description: 'Cuerpo mal formado o campos inválidos.' })
  @ApiUnauthorizedResponse({ description: 'Credenciales inválidas.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos de login.' })
  async login(@Body() loginDto: LoginDTO) {
    return await this.authService.login(loginDto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Renovar accessToken mediante refreshToken',
    description:
      'Público. Valida el refreshToken, lo rota en base de datos y retorna un nuevo par de tokens.',
  })
  @ApiOkResponse({ description: 'Tokens renovados correctamente.' })
  @ApiUnauthorizedResponse({ description: 'Refresh token inválido, revocado o expirado.' })
  @ApiTooManyRequestsResponse({ description: 'Demasiados intentos de refresh.' })
  async refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return await this.authService.refresh(refreshTokenDto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cerrar sesión',
    description: 'Todos los roles. Revoca el refreshToken almacenado en base de datos.',
  })
  @ApiOkResponse({ description: 'Sesión cerrada correctamente.' })
  @ApiUnauthorizedResponse({ description: 'Falta el token o venció.' })
  async logout(@CurrentUser() user: JwtPayload) {
    return await this.authService.logout(user.sub);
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

  @Patch('me/password')
  @UseGuards(JwtHeadersGuard, RolesGuard)
  @Roles('owner', 'vet', 'reception', 'admin')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Cambiar contraseña del usuario autenticado',
    description: 'Todos los roles. Valida la contraseña actual y hashea la nueva con bcrypt (coste 12).',
  })
  @ApiOkResponse({ description: 'Contraseña actualizada correctamente.' })
  @ApiUnauthorizedResponse({ description: 'Contraseña actual incorrecta o token inválido.' })
  async changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return await this.authService.changePassword(
      user.sub,
      dto.currentPassword,
      dto.newPassword,
    );
  }
}
