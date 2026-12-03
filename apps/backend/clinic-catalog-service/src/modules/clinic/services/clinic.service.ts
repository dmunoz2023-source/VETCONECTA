import { Injectable, NotFoundException } from '@nestjs/common';
import { Clinic } from '../entities/clinic.entity';
import { ClinicRepository } from '../repositories/clinic.repository';

export type ClinicContact = Pick<Clinic, 'phone' | 'emergencyPhone' | 'whatsapp'>;

/** [G1] Contacto oficial de la clínica para el botón de emergencia (BR-11). */
@Injectable()
export class ClinicService {
  constructor(private readonly clinics: ClinicRepository) {}

  async getContact(): Promise<ClinicContact> {
    const clinic = await this.clinics.findMain();
    if (!clinic) {
      throw new NotFoundException('La clínica no está configurada.');
    }
    const { phone, emergencyPhone, whatsapp } = clinic;
    return { phone, emergencyPhone, whatsapp };
  }
}
