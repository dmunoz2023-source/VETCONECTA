import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ClinicalEventEntity } from '../entities/clinical-event.entity';
import {
  CreateClinicalEventDto,
  ClinicalEventType,
  UpdateClinicalEventDto,
} from '../dto/create-clinical-event.dto';
import { CreateTreatmentDto } from '../dto/create-treatment.dto';
import {
  ClinicalEventRepository,
  NewTreatment,
} from '../repositories/clinical-event.repository';
import { ClientsPetsClient } from '../clients/clients-pets.client';
import { NotificationsClient } from '../clients/notifications.client';
import { TreatmentEntity } from '../entities/treatment.entity';

@Injectable()
export class ClinicalEventService {
  private readonly logger = new Logger(ClinicalEventService.name);

  constructor(
    private readonly clinicalEventRepository: ClinicalEventRepository,
    private readonly clientsPetsClient: ClientsPetsClient,
    private readonly notificationsClient: NotificationsClient,
  ) {}

  async create(
    createDto: CreateClinicalEventDto,
    veterinarianId: string,
    ip: string | null = null,
  ): Promise<ClinicalEventEntity> {
    let ownerUserId: string | null | undefined;
    if (createDto.type === ClinicalEventType.VACCINE) {
      ownerUserId = await this.clientsPetsClient.getPetOwnerId(createDto.petId);
    } else {
      await this.clientsPetsClient.assertPetExists(createDto.petId);
    }
    const { eventData, vaccinationData } = this.prepareEventData(createDto);

    const event = await this.clinicalEventRepository.save(
      {
        ...eventData,
        veterinarianId,
      },
      veterinarianId,
      vaccinationData,
      this.mapTreatments(createDto.petId, createDto.treatments),
      { role: 'vet', ip },
    );

    if (vaccinationData && ownerUserId) {
      void this.notificationsClient
        .create({
          userId: ownerUserId,
          petId: createDto.petId,
          title: `Próxima dosis de ${vaccinationData.vaccine}`,
          body: `La próxima dosis de ${vaccinationData.vaccine} está programada para el ${vaccinationData.boosterDate}.`,
        })
        .catch((error: unknown) => {
          this.logger.error(
            'No se pudo crear el aviso de próxima dosis.',
            error instanceof Error ? error.stack : String(error),
          );
        });
    }

    return event;
  }

  async update(
    id: string,
    updateDto: UpdateClinicalEventDto,
    user: JwtPayload,
    ip: string | null = null,
  ): Promise<ClinicalEventEntity> {
    if (updateDto.treatments !== undefined && user.role !== 'vet') {
      throw new ForbiddenException(
        'Solo un veterinario puede definir tratamientos.',
      );
    }

    const existingEvent = await this.clinicalEventRepository.findById(id);
    if (!existingEvent) {
      throw new NotFoundException('No se encontró el evento clínico.');
    }

    if (user.role !== 'admin' && existingEvent.veterinarianId !== user.sub) {
      throw new ForbiddenException(
        'Solo el veterinario autor o un administrador puede editar este evento.',
      );
    }

    if (updateDto.petId !== existingEvent.petId) {
      throw new BadRequestException(
        'No se puede cambiar la mascota asociada al evento clínico.',
      );
    }

    const { eventData, vaccinationData } = this.prepareEventData(updateDto);
    const updatedEvent = await this.clinicalEventRepository.update(
      id,
      eventData,
      user.sub,
      vaccinationData,
      updateDto.treatments === undefined
        ? undefined
        : this.mapTreatments(existingEvent.petId, updateDto.treatments),
      { role: user.role, ip },
    );
    if (!updatedEvent) {
      throw new NotFoundException('No se encontró el evento clínico.');
    }

    return updatedEvent;
  }

  private prepareEventData(
    dto: CreateClinicalEventDto,
  ): {
    eventData: {
      petId: string;
      type: ClinicalEventType;
      date: Date;
      weightKg: number | null;
      temperatureC: number | null;
      reason: string | null;
      diagnosis: string | null;
      notes: string;
      nextCheckup: string | null;
    };
    vaccinationData:
      | { vaccine: string; batch: string; boosterDate: string }
      | undefined;
  } {
    const eventDate = new Date(dto.date);
    if (eventDate > new Date()) {
      throw new BadRequestException(
        'La fecha del evento clínico no puede ser futura.',
      );
    }

    let vaccinationData:
      | { vaccine: string; batch: string; boosterDate: string }
      | undefined;
    if (dto.type === ClinicalEventType.VACCINE) {
      if (
        !dto.vaccineName ||
        !dto.batch ||
        !dto.boosterDate ||
        dto.diagnosis !== undefined ||
        dto.nextCheckup !== undefined
      ) {
        throw new BadRequestException(
          'Las vacunas requieren nombre, lote y fecha de próxima dosis, y no aceptan diagnóstico ni próximo control.',
        );
      }

      vaccinationData = {
        vaccine: dto.vaccineName,
        batch: dto.batch,
        boosterDate: dto.boosterDate,
      };
    } else if (
      !dto.diagnosis ||
      !dto.nextCheckup ||
      dto.vaccineName !== undefined ||
      dto.batch !== undefined ||
      dto.boosterDate !== undefined
    ) {
      throw new BadRequestException(
        'Las consultas y controles requieren diagnóstico y próximo control, y no aceptan datos de vacuna.',
      );
    }

    return {
      eventData: {
        petId: dto.petId,
        type: dto.type,
        date: eventDate,
        weightKg: dto.weightKg,
        temperatureC: dto.temperatureC ?? null,
        reason: dto.reason ?? null,
        diagnosis: dto.diagnosis ?? null,
        notes: dto.notes,
        nextCheckup: dto.nextCheckup ?? null,
      },
      vaccinationData,
    };
  }

  async findByPetId(
    petId: string,
    user: JwtPayload,
  ): Promise<ClinicalEventEntity[]> {
    await this.assertCanReadPet(petId, user);

    return this.clinicalEventRepository.findByPetId(petId);
  }

  /** [M2] Carnet paginado (más reciente primero): la página pedida y el total de eventos de la mascota. */
  async findCarnetPage(
    petId: string,
    user: JwtPayload,
    page: number,
    limit: number,
  ): Promise<{ events: ClinicalEventEntity[]; total: number }> {
    await this.assertCanReadPet(petId, user);

    const [events, total] = await this.clinicalEventRepository.findHistoryByPetId(
      petId,
      page,
      limit,
    );
    return { events, total };
  }

  /** BR-8: un dueño solo lee el carnet de sus propias mascotas. */
  private async assertCanReadPet(petId: string, user: JwtPayload): Promise<void> {
    if (user.role === 'owner') {
      await this.clientsPetsClient.assertPetOwnership(petId, user.sub);
    }
  }
  async findTreatmentsByPetId(
    petId: string,
    user: JwtPayload,
    includeInactive: boolean,
  ): Promise<TreatmentEntity[]> {
    await this.assertCanReadPet(petId, user);
    return this.clinicalEventRepository.findTreatmentsByPetId(
      petId,
      includeInactive,
    );
  }

  private mapTreatments(
    petId: string,
    treatments: CreateTreatmentDto[] = [],
  ): NewTreatment[] {
    return treatments.map((treatment) => ({
      petId,
      medication: treatment.medication,
      dose: treatment.dose,
      route: treatment.route,
      frequencyHours: treatment.frequencyHours,
      durationDays: treatment.durationDays,
      startDate: new Date(treatment.startDate),
      instructions: treatment.instructions ?? null,
      active: true,
    }));
  }
}
