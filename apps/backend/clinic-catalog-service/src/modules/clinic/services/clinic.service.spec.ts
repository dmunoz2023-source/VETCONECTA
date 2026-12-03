import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Clinic } from '../entities/clinic.entity';
import { ClinicService } from './clinic.service';

describe('ClinicService (G1)', () => {
  const build = (found: Partial<Clinic> | null) => {
    const findOne = jest.fn().mockResolvedValue(found);
    return { service: new ClinicService({ findOne } as unknown as Repository<Clinic>), findOne };
  };

  it('devuelve solo los teléfonos de contacto de la clínica (BR-11)', async () => {
    const { service, findOne } = build({
      id: 1,
      phone: '+56 2 2345 6789',
      emergencyPhone: '+56 9 8765 4321',
      whatsapp: '+56 9 1111 2222',
    });

    await expect(service.getContact()).resolves.toEqual({
      phone: '+56 2 2345 6789',
      emergencyPhone: '+56 9 8765 4321',
      whatsapp: '+56 9 1111 2222',
    });
    expect(findOne).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it('responde 404 si la clínica no está configurada', async () => {
    const { service } = build(null);

    await expect(service.getContact()).rejects.toBeInstanceOf(NotFoundException);
  });
});
