import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClinicController } from './controllers/clinic.controller';
import { Clinic } from './entities/clinic.entity';
import { ClinicRepository } from './repositories/clinic.repository';
import { ClinicService } from './services/clinic.service';

@Module({
  imports: [TypeOrmModule.forFeature([Clinic])],
  controllers: [ClinicController],
  providers: [ClinicRepository, ClinicService],
})
export class ClinicModule {}
