import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClinicalAuditLogEntity } from '../modules/clinical/entities/clinical-audit-log.entity';
import { ClinicalEventEntity } from '../modules/clinical/entities/clinical-event.entity';
import { TreatmentEntity } from '../modules/clinical/entities/treatment.entity';
import { VaccinationDetailsEntity } from '../modules/clinical/entities/vaccination-details.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('database.host'),
        port: configService.get<number>('database.port'),
        username: configService.get<string>('database.username'),
        password: configService.get<string>('database.password'),
        database: configService.get<string>('database.name'),
        schema: 'clinical',
        entities: [
          ClinicalEventEntity,
          VaccinationDetailsEntity,
          TreatmentEntity,
          ClinicalAuditLogEntity,
        ],
        synchronize: false,
      }),
    }),
  ],
})
export class DatabaseModule {}