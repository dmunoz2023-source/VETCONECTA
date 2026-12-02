import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { ChangePasswordDto } from '../modules/auth/dto/change-password.dto';
import { UpdateInternalEmailDto } from '../modules/auth/dto/update-internal-email.dto';
import { AuthService } from '../modules/auth/services/auth.service';

@ApiExcludeController()
@Controller('internal/auth')
@UseGuards(InternalKeyGuard)
export class InternalAuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * PATCH /internal/auth/users/:userId/email
   * Sincronización interna de correo desde clients-pets-service (K3 / FR-14).
   */
  @Patch('users/:userId/email')
  async updateEmail(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateInternalEmailDto,
  ) {
    return this.authService.updateUserEmail(userId, dto.email);
  }

  /**
   * PUT /internal/auth/users/:userId/password
   * Cambio interno de contraseña desde clients-pets-service (K3 / FR-14).
   */
  @Put('users/:userId/password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(
      userId,
      dto.currentPassword,
      dto.newPassword,
    );
  }
}
