import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { RegisterDeviceDto } from '../dto/register-device.dto';
import { DeviceTokenEntity } from '../entities/device-token.entity';
import { DevicesService } from '../services/devices.service';

@Controller('v1/notifications/devices')
@ApiTags('devices')
@ApiBearerAuth()
@UseGuards(JwtHeadersGuard, RolesGuard)
@Roles('owner')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Vincular un token FCM al usuario autenticado' })
  @ApiCreatedResponse({ type: DeviceTokenEntity })
  @ApiBadRequestResponse({ description: 'El token o la plataforma no son válidos.' })
  @ApiUnauthorizedResponse({ description: 'Falta autenticación válida.' })
  @ApiForbiddenResponse({ description: 'El rol no tiene permiso para esta operación.' })
  register(
    @Body() device: RegisterDeviceDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<DeviceTokenEntity> {
    return this.devicesService.register(user.sub, device);
  }

  @Delete(':token')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Desvincular un token FCM propio' })
  @ApiNoContentResponse({ description: 'Token desvinculado correctamente.' })
  @ApiNotFoundResponse({
    description: 'El token no existe o no pertenece al usuario autenticado.',
  })
  @ApiUnauthorizedResponse({ description: 'Falta autenticación válida.' })
  @ApiForbiddenResponse({ description: 'El rol no tiene permiso para esta operación.' })
  remove(
    @Param('token') token: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<void> {
    return this.devicesService.remove(user.sub, token);
  }
}
