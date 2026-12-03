import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Clinic } from '../entities/clinic.entity';

/** [M4] Capa de persistencia de catalog.clinic, que tiene una sola fila. */
@Injectable()
export class ClinicRepository {
  constructor(
    @InjectRepository(Clinic)
    private readonly repo: Repository<Clinic>,
  ) {}

  findMain(): Promise<Clinic | null> {
    return this.repo.findOne({ where: { id: 1 } });
  }
}
