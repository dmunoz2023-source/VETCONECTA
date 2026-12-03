import {
  Controller,
  Get,
  NotFoundException,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { ClientsRepository } from '../modules/clients/repositories/clients.repository';

@ApiExcludeController()
@Controller('internal/clients')
@UseGuards(InternalKeyGuard)
export class InternalClientsController {
  constructor(private readonly clientsRepository: ClientsRepository) {}

  /**
   * GET /internal/clients/by-rut/:rut
   * Consulta interna protegida por X-Internal-Key usada por auth-service en login por RUT.
   */
  @Get('by-rut/:rut')
  async getInternalClientByRut(@Param('rut') rut: string) {
    const client = await this.clientsRepository.findByRut(rut);
    if (!client) {
      throw new NotFoundException(
        `No se encontró un cliente activo con el RUT ${rut}.`,
      );
    }

    return {
      id: client.id,
      userId: client.userId,
      rut: client.rut,
      active: client.active,
    };
  }

  /**
   * GET /internal/clients/by-user/:userId
   * Consulta interna protegida por X-Internal-Key usada por auth-service para resolver clientId.
   */
  @Get('by-user/:userId')
  async getInternalClientByUserId(@Param('userId') userId: string) {
    const client = await this.clientsRepository.findByUserId(userId);
    if (!client) {
      throw new NotFoundException(
        `No se encontró un cliente activo para el usuario ${userId}.`,
      );
    }

    return {
      id: client.id,
      userId: client.userId,
      rut: client.rut,
      active: client.active,
    };
  }
}
