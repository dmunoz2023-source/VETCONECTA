import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import type { Response } from 'express';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { GetCarnetQueryDto } from '../dto/get-carnet-query.dto';
import { ClinicalEventService } from '../services/clinical-event.service';
import { ClinicalEventController } from './clinical-event.controller';

// libs/shared importa el @nestjs/common de la raíz del monorepo (ESM), que jest no carga; aquí se prueba
// la lógica de paginación del controlador, no los decoradores ni los guards.
jest.mock('@app/shared/decorators/current-user.decorator', () => ({ CurrentUser: () => () => undefined }));
jest.mock('@app/shared/decorators/roles.decorator', () => ({ Roles: () => () => undefined }));
jest.mock('@app/shared/guards/jwt-headers.guard', () => ({ JwtHeadersGuard: class {} }));
jest.mock('@app/shared/guards/roles.guard', () => ({ RolesGuard: class {} }));

const PET_ID = '11111111-1111-4111-8111-111111111111';
const vet: JwtPayload = { sub: 'vet-1', email: 'v@vet.cl', role: 'vet' };

describe('ClinicalEventController.getCarnet [M2]', () => {
  const service = {
    findByPetId: jest.fn(),
    findCarnetPage: jest.fn(),
    findTreatmentsByPetId: jest.fn(),
  };
  const res = { setHeader: jest.fn() };
  let controller: ClinicalEventController;

  beforeEach(() => {
    jest.resetAllMocks();
    controller = new ClinicalEventController(service as unknown as ClinicalEventService);
  });

  it('sin page ni limit devuelve el carnet completo, como antes', async () => {
    service.findByPetId.mockResolvedValue([{ id: 'e1' }]);

    await expect(controller.getCarnet(PET_ID, vet, {}, res as unknown as Response)).resolves.toEqual([{ id: 'e1' }]);
    expect(service.findCarnetPage).not.toHaveBeenCalled();
    expect(res.setHeader).not.toHaveBeenCalled();
  });

  it('con page y limit devuelve la página y el total en X-Total-Count', async () => {
    service.findCarnetPage.mockResolvedValue({ events: [{ id: 'e1' }], total: 42 });

    await expect(
      controller.getCarnet(PET_ID, vet, { page: 3, limit: 5 }, res as unknown as Response),
    ).resolves.toEqual([{ id: 'e1' }]);
    expect(service.findCarnetPage).toHaveBeenCalledWith(PET_ID, vet, 3, 5);
    expect(res.setHeader).toHaveBeenCalledWith('X-Total-Count', '42');
  });

  it('si solo viene page, el tamaño de página es 10', async () => {
    service.findCarnetPage.mockResolvedValue({ events: [], total: 0 });

    await controller.getCarnet(PET_ID, vet, { page: 2 }, res as unknown as Response);

    expect(service.findCarnetPage).toHaveBeenCalledWith(PET_ID, vet, 2, 10);
  });

  it('si solo viene limit, empieza en la página 1', async () => {
    service.findCarnetPage.mockResolvedValue({ events: [], total: 0 });

    await controller.getCarnet(PET_ID, vet, { limit: 20 }, res as unknown as Response);

    expect(service.findCarnetPage).toHaveBeenCalledWith(PET_ID, vet, 1, 20);
  });
});

describe('ClinicalEventController.getTreatments [K1]', () => {
  const service = { findTreatmentsByPetId: jest.fn() };
  let controller: ClinicalEventController;

  beforeEach(() => {
    jest.resetAllMocks();
    controller = new ClinicalEventController(
      service as unknown as ClinicalEventService,
    );
  });

  it('uses active treatments by default', async () => {
    service.findTreatmentsByPetId.mockResolvedValue([]);

    await controller.getTreatments(PET_ID, vet, {});

    expect(service.findTreatmentsByPetId).toHaveBeenCalledWith(
      PET_ID,
      vet,
      false,
    );
  });

  it('includes historical treatments only when all=true', async () => {
    service.findTreatmentsByPetId.mockResolvedValue([]);

    await controller.getTreatments(PET_ID, vet, { all: true });

    expect(service.findTreatmentsByPetId).toHaveBeenCalledWith(
      PET_ID,
      vet,
      true,
    );
  });
});

describe('GetCarnetQueryDto [M2]', () => {
  const errorsFor = (plain: object) => validate(plainToInstance(GetCarnetQueryDto, plain));

  it('acepta la consulta vacía (carnet sin paginar)', async () => {
    await expect(errorsFor({})).resolves.toHaveLength(0);
  });

  it('acepta page y limit numéricos en texto, como llegan por query string', async () => {
    await expect(errorsFor({ page: '2', limit: '25' })).resolves.toHaveLength(0);
  });

  it.each([{ page: '0' }, { page: '-1' }, { limit: '0' }, { limit: '51' }, { page: 'abc' }])(
    'rechaza %j',
    async (query) => {
      await expect(errorsFor(query)).resolves.not.toHaveLength(0);
    },
  );
});
