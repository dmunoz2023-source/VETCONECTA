import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ClinicalEventEntity } from '../entities/clinical-event.entity';
import { VaccinationDetailsEntity } from '../entities/vaccination-details.entity';

type NewClinicalEvent = Pick<
  ClinicalEventEntity,
  | 'petId'
  | 'veterinarianId'
  | 'type'
  | 'date'
  | 'weightKg'
  | 'temperatureC'
  | 'reason'
  | 'diagnosis'
  | 'notes'
  | 'nextCheckup'
>;

type NewVaccinationDetails = Pick<
  VaccinationDetailsEntity,
  'vaccine' | 'batch' | 'boosterDate'
>;

type UpdatedClinicalEvent = Omit<NewClinicalEvent, 'veterinarianId'>;

/** [K4] Datos del actor que acompañan al registro de auditoría. */
export interface AuditActor {
  role: string;
  ip: string | null;
}

@Injectable()
export class ClinicalEventRepository {
  constructor(
    @InjectRepository(ClinicalEventEntity)
    private readonly repository: Repository<ClinicalEventEntity>,
  ) {}

  async save(
    eventData: NewClinicalEvent,
    actorUserId: string,
    vaccinationData?: NewVaccinationDetails,
    audit?: AuditActor,
  ): Promise<ClinicalEventEntity> {
    return this.repository.manager.transaction(async (manager) => {
      const event = await manager.save(
        ClinicalEventEntity,
        manager.create(ClinicalEventEntity, eventData),
      );

      if (vaccinationData) {
        event.vaccinationDetails = await manager.save(
          VaccinationDetailsEntity,
          manager.create(VaccinationDetailsEntity, {
            ...vaccinationData,
            clinicalEvent: event,
          }),
        );
      }

      await this.writeAuditEntry(
        manager,
        actorUserId,
        'CREATE',
        event,
        audit,
      );

      return event;
    });
  }

  findById(id: string): Promise<ClinicalEventEntity | null> {
    return this.repository.findOne({
      where: { id },
      relations: { vaccinationDetails: true },
    });
  }

  async update(
    id: string,
    eventData: UpdatedClinicalEvent,
    actorUserId: string,
    vaccinationData?: NewVaccinationDetails,
    audit?: AuditActor,
  ): Promise<ClinicalEventEntity | null> {
    return this.repository.manager.transaction(async (manager) => {
      const event = await manager.findOne(ClinicalEventEntity, {
        where: { id },
        relations: { vaccinationDetails: true },
      });
      if (!event) {
        return null;
      }

      Object.assign(event, eventData);
      const updatedEvent = await manager.save(ClinicalEventEntity, event);

      if (vaccinationData) {
        const details = updatedEvent.vaccinationDetails
          ? Object.assign(updatedEvent.vaccinationDetails, vaccinationData)
          : manager.create(VaccinationDetailsEntity, {
              ...vaccinationData,
              clinicalEvent: updatedEvent,
            });
        updatedEvent.vaccinationDetails = await manager.save(
          VaccinationDetailsEntity,
          details,
        );
      } else if (updatedEvent.vaccinationDetails) {
        await manager.remove(
          VaccinationDetailsEntity,
          updatedEvent.vaccinationDetails,
        );
        updatedEvent.vaccinationDetails = null;
      }

      await this.writeAuditEntry(
        manager,
        actorUserId,
        'UPDATE',
        updatedEvent,
        audit,
      );

      return updatedEvent;
    });
  }

  private async writeAuditEntry(
    manager: EntityManager,
    actorUserId: string,
    action: 'CREATE' | 'UPDATE',
    event: ClinicalEventEntity,
    audit?: AuditActor,
  ): Promise<void> {
    const data = {
      ...event,
      vaccinationDetails: event.vaccinationDetails
        ? {
            vaccine: event.vaccinationDetails.vaccine,
            batch: event.vaccinationDetails.batch,
            boosterDate: event.vaccinationDetails.boosterDate,
          }
        : null,
    };

    await manager.query(
      `INSERT INTO clinical.audit_log
        (actor_user_id, action, entity, entity_id, data, actor_role, ip)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
      [
        actorUserId,
        action,
        'clinical_event',
        event.id,
        JSON.stringify(data),
        audit?.role ?? null,
        audit?.ip ?? null,
      ],
    );
  }

  findByPetId(petId: string): Promise<ClinicalEventEntity[]> {
    return this.repository.find({
      where: { petId },
      order: { date: 'DESC' },
      relations: { vaccinationDetails: true },
    });
  }

  /** [M2] Página del carnet (más reciente primero) y el total de eventos de la mascota. */
  findHistoryByPetId(
    petId: string,
    page: number,
    limit: number,
  ): Promise<[ClinicalEventEntity[], number]> {
    return this.repository.findAndCount({
      where: { petId },
      order: { date: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: { vaccinationDetails: true },
    });
  }
}
