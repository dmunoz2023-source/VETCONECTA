import { NotFoundException } from '@nestjs/common';
import { ClinicRepository } from '../repositories/clinic.repository';
import { ClinicService } from './clinic.service';

describe('ClinicService [M4]', () => {
  const repository = { findMain: jest.fn() };
  const service = new ClinicService(repository as unknown as ClinicRepository);

  it('devuelve solo los datos de contacto (BR-11)', async () => {
    repository.findMain.mockResolvedValue({
      id: 1,
      name: 'Clínica',
      phone: '+56452000000',
      emergencyPhone: '+56912345678',
      whatsapp: '+56912345678',
    });

    await expect(service.getContact()).resolves.toEqual({
      phone: '+56452000000',
      emergencyPhone: '+56912345678',
      whatsapp: '+56912345678',
    });
  });

  it('responde 404 si la clínica no está configurada', async () => {
    repository.findMain.mockResolvedValue(null);
    await expect(service.getContact()).rejects.toThrow(NotFoundException);
  });
});
