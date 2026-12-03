import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DevicesController } from './controllers/devices.controller';
import { DeviceTokenEntity } from './entities/device-token.entity';
import { DeviceTokensRepository } from './repositories/device-tokens.repository';
import { DevicesService } from './services/devices.service';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';

@Module({
  imports: [TypeOrmModule.forFeature([DeviceTokenEntity])],
  controllers: [DevicesController],
  providers: [
    DevicesService,
    DeviceTokensRepository,
    JwtHeadersGuard,
    RolesGuard,
  ],
  exports: [DeviceTokensRepository],
})
export class DevicesModule {}
