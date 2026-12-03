import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { InternalClientsController } from '../../internal/internal-clients.controller';
import { AuthInternalClient } from './clients/auth-internal.client';
import { Client } from './entities/client.entity';
import { ClientsRepository } from './repositories/clients.repository';
import { ClientsService } from './services/clients.service';
import { PetsModule } from '../pets/pets.module';
import { ClientsController } from './controller/clients.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Client]),
    forwardRef(() => PetsModule),
  ],
  controllers: [ClientsController, InternalClientsController],
  providers: [ClientsService, ClientsRepository, InternalKeyGuard, AuthInternalClient],
  exports: [ClientsService, ClientsRepository],
})
export class ClientsModule {}
