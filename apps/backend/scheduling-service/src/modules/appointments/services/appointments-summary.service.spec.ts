import { BadRequestException } from '@nestjs/common';
import { GetAppointmentsSummaryQueryDto } from '../dto/get-appointments-summary-query.dto';
import { AppointmentsRepository } from '../repositories/appointments.repository';
import { AppointmentsSummaryService } from './appointments-summary.service';

/** [L2] Armado del resumen; las consultas SQL se prueban contra PostgreSQL en los e2e. */
describe('AppointmentsSummaryService', () => {
  const repository = { countByPeriod: jest.fn(), countBySpecialty: jest.fn() };
  const service = new AppointmentsSummaryService(repository as unknown as AppointmentsRepository);
  const query = (overrides: Partial<GetAppointmentsSummaryQueryDto> = {}) =>
    Object.assign(new GetAppointmentsSummaryQueryDto(), overrides);

  beforeEach(() => {
    jest.resetAllMocks();
    repository.countByPeriod.mockResolvedValue([]);
    repository.countBySpecialty.mockResolvedValue([]);
  });

  it('suma los totales a partir del detalle por especialidad', async () => {
    repository.countBySpecialty.mockResolvedValue([
      { specialtyId: 'a', total: 5, booked: 2, completed: 1, cancelled: 1, noShow: 1 },
      { specialtyId: 'b', total: 3, booked: 0, completed: 3, cancelled: 0, noShow: 0 },
    ]);

    const summary = await service.summarize(query());

    expect(summary.totals).toEqual({ total: 8, booked: 2, completed: 4, cancelled: 1, noShow: 1 });
    expect(summary.bySpecialty).toHaveLength(2);
  });

  it('sin citas devuelve totales en cero y listas vacías', async () => {
    await expect(service.summarize(query())).resolves.toEqual({
      groupBy: 'day',
      totals: { total: 0, booked: 0, completed: 0, cancelled: 0, noShow: 0 },
      byPeriod: [],
      bySpecialty: [],
    });
  });

  it('pasa los filtros y la agrupación a las dos consultas', async () => {
    const filters = { vetUserId: 'vet-1', from: '2026-11-01', to: '2026-11-30' };

    await service.summarize(query({ ...filters, groupBy: 'week' }));

    expect(repository.countByPeriod).toHaveBeenCalledWith(filters, 'week');
    expect(repository.countBySpecialty).toHaveBeenCalledWith(filters);
  });

  it('acepta un solo día (from igual a to)', async () => {
    await expect(
      service.summarize(query({ from: '2026-11-30', to: '2026-11-30' })),
    ).resolves.toBeDefined();
  });

  it('rechaza from posterior a to sin consultar la base', async () => {
    await expect(
      service.summarize(query({ from: '2026-12-01', to: '2026-11-30' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.countByPeriod).not.toHaveBeenCalled();
  });
});
