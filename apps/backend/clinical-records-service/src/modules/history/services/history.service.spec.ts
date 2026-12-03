import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ClientsPetsClient } from '../../clinical/clients/clients-pets.client';
import { ClinicalEventEntity } from '../../clinical/entities/clinical-event.entity';
import { AppointmentsClient } from '../clients/appointments.client';
import { VetsLookup } from '../clients/vets.lookup';
import { HistoryQueryDto } from '../dto/history-query.dto';
import { HistoryRepository } from '../repositories/history.repository';
import { HistoryService } from './history.service';

const PET_ID = '33333333-3333-4333-8333-333333333332';
const VET_ID = '55555555-5555-4555-8555-555555555552';

const user = (role: JwtPayload['role']): JwtPayload => ({ sub: 'user-1', role }) as JwtPayload;
const query = (overrides: Partial<HistoryQueryDto> = {}): HistoryQueryDto =>
  ({ page: 1, limit: 10, ...overrides }) as HistoryQueryDto;

const consultation = {
  id: 'event-1',
  type: 'consultation',
  date: new Date('2026-11-20T15:00:00Z'),
  weightKg: '12.50',
  temperatureC: null,
  reason: 'Control',
  notes: null,
  nextCheckup: null,
  vaccinationDetails: null,
  veterinarianId: VET_ID,
} as unknown as ClinicalEventEntity;

const vaccination = {
  ...consultation,
  id: 'event-2',
  type: 'vaccine',
  weightKg: null,
  vaccinationDetails: { vaccine: 'Rabia', laboratory: 'Lab', batch: 'L-1', boosterDate: '2027-11-20' },
} as unknown as ClinicalEventEntity;

describe('HistoryService (F3)', () => {
  let history: { findPage: jest.Mock };
  let clientsPets: { assertPetOwnership: jest.Mock };
  let vets: { findNames: jest.Mock };
  let appointments: { findPastByPet: jest.Mock };
  let service: HistoryService;

  beforeEach(() => {
    history = { findPage: jest.fn().mockResolvedValue({ events: [consultation, vaccination], total: 25 }) };
    clientsPets = { assertPetOwnership: jest.fn().mockResolvedValue(undefined) };
    vets = { findNames: jest.fn().mockResolvedValue(new Map([[VET_ID, 'Ana Pérez']])) };
    appointments = { findPastByPet: jest.fn().mockResolvedValue([{ id: 'appt-1', status: 'completed' }]) };
    service = new HistoryService(
      history as unknown as HistoryRepository,
      clientsPets as unknown as ClientsPetsClient,
      vets as unknown as VetsLookup,
      appointments as unknown as AppointmentsClient,
    );
  });

  it('devuelve los eventos con el nombre del veterinario, la paginación y las citas pasadas', async () => {
    const result = await service.getHistory(user('vet'), PET_ID, query());

    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toMatchObject({
      id: 'event-1',
      type: 'consultation',
      weightKg: 12.5,
      temperatureC: null,
      vaccination: null,
      vet: { id: VET_ID, name: 'Ana Pérez' },
    });
    expect(result.meta).toEqual({ total: 25, page: 1, limit: 10, totalPages: 3 });
    expect(result.appointments).toEqual([{ id: 'appt-1', status: 'completed' }]);
    expect(result.appointmentsAvailable).toBe(true);
  });

  it('incluye el detalle de la vacuna cuando el evento es una vacuna', async () => {
    const result = await service.getHistory(user('vet'), PET_ID, query());

    expect(result.data[1].vaccination).toEqual({
      vaccine: 'Rabia',
      laboratory: 'Lab',
      batch: 'L-1',
      boosterDate: '2027-11-20',
    });
  });

  it('pide los nombres una sola vez por veterinario, aunque tenga varios eventos', async () => {
    await service.getHistory(user('vet'), PET_ID, query());

    expect(vets.findNames).toHaveBeenCalledWith([VET_ID]);
  });

  it('deja el nombre en null si el catálogo no conoce al veterinario', async () => {
    vets.findNames.mockResolvedValue(new Map());

    const result = await service.getHistory(user('vet'), PET_ID, query());

    expect(result.data[0].vet).toEqual({ id: VET_ID, name: null });
  });

  it('responde con las citas vacías y avisa si scheduling no respondió', async () => {
    appointments.findPastByPet.mockResolvedValue(null);

    const result = await service.getHistory(user('reception'), PET_ID, query());

    expect(result.appointments).toEqual([]);
    expect(result.appointmentsAvailable).toBe(false);
  });

  it('no consulta la pertenencia para el personal clínico (vet, reception, admin)', async () => {
    for (const role of ['vet', 'reception', 'admin'] as const) {
      await service.getHistory(user(role), PET_ID, query());
    }

    expect(clientsPets.assertPetOwnership).not.toHaveBeenCalled();
  });

  it('el dueño ve solo su mascota: consulta la pertenencia con el id del token (BR-8)', async () => {
    await service.getHistory(user('owner'), PET_ID, query());

    expect(clientsPets.assertPetOwnership).toHaveBeenCalledWith(PET_ID, 'user-1');
  });

  it('si la mascota no es del dueño se responde 403 y no se lee el historial', async () => {
    clientsPets.assertPetOwnership.mockRejectedValue(new ForbiddenException());

    await expect(service.getHistory(user('owner'), PET_ID, query())).rejects.toBeInstanceOf(ForbiddenException);
    expect(history.findPage).not.toHaveBeenCalled();
  });

  it('pasa el filtro por tipo y el rango de fechas al repositorio', async () => {
    await service.getHistory(user('vet'), PET_ID, query({ type: 'vaccine', from: '2026-01-01', to: '2026-01-31' }));

    const args = history.findPage.mock.calls[0][0];
    expect(args.type).toBe('vaccine');
    expect(args.from).toEqual(new Date('2026-01-01'));
    // un `to` sin hora incluye el día completo
    expect(args.toExclusive).toEqual(new Date('2026-02-01T00:00:00.000Z'));
  });

  it('un `to` con hora se toma tal cual (más 1 ms para dejarlo exclusivo)', async () => {
    await service.getHistory(user('vet'), PET_ID, query({ to: '2026-01-31T12:00:00Z' }));

    expect(history.findPage.mock.calls[0][0].toExclusive).toEqual(new Date('2026-01-31T12:00:00.001Z'));
  });

  it('rechaza con 400 un rango en que from es posterior a to', async () => {
    await expect(
      service.getHistory(user('vet'), PET_ID, query({ from: '2026-03-01', to: '2026-01-01' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(history.findPage).not.toHaveBeenCalled();
  });
});
