import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ClinicController } from './clinic.controller';
import { ClinicService } from '../services/clinic.service';

describe('ClinicController', () => {
  it('expone GET /v1/catalog/clinic/contact de forma publica sin JwtHeadersGuard', async () => {
    const contact = {
      phone: '+56452000000',
      emergencyPhone: '+56912345678',
      whatsapp: '+56912345678',
    };
    const clinicService = {
      getContact: jest.fn().mockResolvedValue(contact),
    } as unknown as ClinicService;

    const controller = new ClinicController(clinicService);

    expect(Reflect.getMetadata(GUARDS_METADATA, ClinicController)).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, ClinicController.prototype.getContact)).toBeUndefined();
    await expect(controller.getContact()).resolves.toEqual(contact);
  });
});
