import { Injectable } from '@nestjs/common';
import { CatalogClient } from '../../schedules/clients/catalog.client';
import { VetBlocksRepository } from '../../schedules/repositories/vet-blocks.repository';
import { DayBlocksService } from '../../schedules/services/day-blocks.service';
import { formatClinicDateTime } from '../../schedules/utils/clinic-time';
import { vetBlockRange } from '../../schedules/utils/vet-block-range';
import { AvailabilityPort, AvailableBlock } from './availability.port';

/**
 * [FIX-G2] Valida la reserva contra la misma disponibilidad calculada que publica
 * GET /v1/scheduling/availability (G1/G3): turnos del veterinario divididos según
 * la duración de la especialidad, sin los bloqueos.
 *
 * A diferencia de ese listado, aquí NO se descartan las horas con cita: ese
 * choque lo detecta la transacción de la reserva y responde 409 (BR-5). Las horas
 * pasadas las rechaza antes AppointmentsService.
 */
@Injectable()
export class ComputedAvailabilityAdapter extends AvailabilityPort {
  constructor(
    private readonly catalog: CatalogClient,
    private readonly dayBlocks: DayBlocksService,
    private readonly vetBlocks: VetBlocksRepository,
  ) {
    super();
  }

  async findBlock(
    vetUserId: string,
    specialtyId: string,
    startTime: Date,
  ): Promise<AvailableBlock | null> {
    // BR-4: el veterinario debe estar activo y atender la especialidad. Si catálogo
    // no responde, CatalogClient lanza 503 y la reserva se aborta.
    const vet = await this.catalog.findVet(vetUserId);
    const specialty = vet?.active
      ? vet.specialties.find(({ id }) => id === specialtyId)
      : undefined;
    if (!specialty) {
      return null;
    }

    // Los turnos y bloqueos están en hora local, así que el día es el de la clínica.
    const date = formatClinicDateTime(startTime).slice(0, 10);
    const candidates = await this.dayBlocks.generate(vetUserId, date, specialty.durationMinutes);
    const block = candidates.find((item) => item.startTime.getTime() === startTime.getTime());
    if (!block) {
      return null;
    }

    const vetBlocks = await this.vetBlocks.findByVet(vetUserId, date, date);
    const isBlocked = vetBlocks
      .map(vetBlockRange)
      .some(({ from, to }) => block.startTime < to && from < block.endTime);

    // La cita no usa filas de availability_slots: slot_id queda en NULL.
    return isBlocked ? null : { startTime: block.startTime, endTime: block.endTime, slotId: null };
  }
}
