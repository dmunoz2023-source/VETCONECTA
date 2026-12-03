import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientsPetsClient } from './clients/clients-pets.client';
import { ClinicalEventController } from './controllers/clinical-event.controller';
import { AuditController } from './controllers/audit.controller';
import { ClinicalAuditLogEntity } from './entities/clinical-audit-log.entity';
import { ClinicalEventEntity } from './entities/clinical-event.entity';
import { TreatmentEntity } from './entities/treatment.entity';
import { VaccinationDetailsEntity } from './entities/vaccination-details.entity';
import { ClinicalAuditRepository } from './repositories/clinical-audit.repository';
import { ClinicalEventRepository } from './repositories/clinical-event.repository';
import { ClinicalEventService } from './services/clinical-event.service';

@Module({
  imports: [
    HttpModule.register({ timeout: 3000 }),
    TypeOrmModule.forFeature([
      ClinicalEventEntity,
      VaccinationDetailsEntity,
      TreatmentEntity,
      ClinicalAuditLogEntity,
    ]),
  ],
  controllers: [ClinicalEventController, AuditController],
  providers: [
    ClientsPetsClient,
    ClinicalEventRepository,
    ClinicalEventService,
    ClinicalAuditRepository,
  ],
  exports: [ClientsPetsClient],
})
export class ClinicalEventModule {}
