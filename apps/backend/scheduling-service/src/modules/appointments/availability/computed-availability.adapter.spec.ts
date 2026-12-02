import { ServiceUnavailableException } from '@nestjs/common';
import { CatalogClient } from '../../schedules/clients/catalog.client';
import { VetBlock } from '../../schedules/entities/vet-block.entity';
import { VetSchedule } from '../../schedules/entities/vet-schedule.entity';
import { VetBlocksRepository } from '../../schedules/repositories/vet-blocks.repository';
import { VetSchedulesRepository } from '../../schedules/repositories/vet-schedules.repository';
import { DayBlocksService } from '../../schedules/services/day-blocks.service';
import { clinicTimeToDate, dayOfWeek } from '../../schedules/utils/clinic-time';
import { ComputedAvailabilityAdapter } from './computed-availability.adapter';

/** [FIX-G2] La reserva acepta exactamente las horas que calculan los horarios. */
describe('ComputedAvailabilityAdapter', () => {
  const VET = 'vet-1';
  const SPECIALTY = 'consulta';
  const DATE = '2030-03-12';
  const at = (time: string, date = DATE) => clinicTimeToDate(date, time);

  const catalog = { findVet: jest.fn() };
  const schedules = { findByVetAndDay: jest.fn() };
  const vetBlocks = { findByVet: jest.fn() };
  const adapter = new ComputedAvailabilityAdapter(
    catalog as unknown as CatalogClient,
    new DayBlocksService(schedules as unknown as VetSchedulesRepository),
    vetBlocks as unknown as VetBlocksRepository,
  );

  const vet = (overrides = {}) => ({
    userId: VET,
    active: true,
    specialties: [{ id: SPECIALTY, name: 'Consulta', durationMinutes: 30 }],
    ...overrides,
  });
  const shift = (startTime: string, endTime: string) => ({ startTime, endTime }) as VetSchedule;
  const vetBlock = (startTime: string | null, endTime: string | null) =>
    ({ date: DATE, startTime, endTime }) as VetBlock;

  beforeEach(() => {
    jest.resetAllMocks();
    catalog.findVet.mockResolvedValue(vet());
    schedules.findByVetAndDay.mockResolvedValue([shift('09:00', '11:00')]);
    vetBlocks.findByVet.mockResolvedValue([]);
  });

  it('devuelve el bloque que empieza a la hora pedida, sin slotId', async () => {
    await expect(adapter.findBlock(VET, SPECIALTY, at('10:30'))).resolves.toEqual({
      startTime: at('10:30'),
      endTime: at('11:00'),
      slotId: null,
    });
  });

  it.each([
    ['antes del turno', '08:30'],
    ['a mitad de un bloque', '09:15'],
    ['cuando termina el turno', '11:00'],
  ])('devuelve null %s', async (_caso, time) => {
    await expect(adapter.findBlock(VET, SPECIALTY, at(time))).resolves.toBeNull();
  });

  it.each([
    ['no existe', null],
    ['está inactivo', vet({ active: false })],
    ['no atiende la especialidad', vet({ specialties: [] })],
  ])('devuelve null si el veterinario %s', async (_caso, summary) => {
    catalog.findVet.mockResolvedValue(summary);

    await expect(adapter.findBlock(VET, SPECIALTY, at('09:00'))).resolves.toBeNull();
  });

  it.each([
    ['de día completo', null, null],
    ['que se cruza en parte con la hora', '09:15', '09:45'],
  ])('devuelve null con un bloqueo %s', async (_caso, start, end) => {
    vetBlocks.findByVet.mockResolvedValue([vetBlock(start, end)]);

    await expect(adapter.findBlock(VET, SPECIALTY, at('09:00'))).resolves.toBeNull();
  });

  it('un bloqueo que solo toca el borde no impide reservar', async () => {
    vetBlocks.findByVet.mockResolvedValue([vetBlock('09:30', '10:00')]);

    await expect(adapter.findBlock(VET, SPECIALTY, at('09:00'))).resolves.not.toBeNull();
    await expect(adapter.findBlock(VET, SPECIALTY, at('10:00'))).resolves.not.toBeNull();
  });

  it('usa el día de la clínica aunque en UTC ya sea el día siguiente', async () => {
    schedules.findByVetAndDay.mockResolvedValue([shift('22:00', '23:00')]);
    const start = at('22:30');
    expect(start.toISOString().slice(0, 10)).not.toBe(DATE);

    await expect(adapter.findBlock(VET, SPECIALTY, start)).resolves.not.toBeNull();
    expect(schedules.findByVetAndDay).toHaveBeenCalledWith(VET, dayOfWeek(DATE));
    expect(vetBlocks.findByVet).toHaveBeenCalledWith(VET, DATE, DATE);
  });

  it('propaga el 503 si catálogo no responde', async () => {
    catalog.findVet.mockRejectedValue(new ServiceUnavailableException());

    await expect(adapter.findBlock(VET, SPECIALTY, at('09:00'))).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
