import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListAppointmentsQueryDto } from './list-appointments-query.dto';

const VET = '55555555-5555-5555-5555-555555555551';

async function errorsFor(query: Record<string, unknown>) {
  const dto = plainToInstance(ListAppointmentsQueryDto, query);
  return { dto, errors: await validate(dto) };
}

describe('ListAppointmentsQueryDto [FIX-M1]', () => {
  it('acepta la consulta sin filtros', async () => {
    const { errors } = await errorsFor({});
    expect(errors).toHaveLength(0);
  });

  it('acepta todos los filtros y separa los estados por coma', async () => {
    const { dto, errors } = await errorsFor({
      vetId: VET,
      specialtyId: VET,
      status: 'booked, confirmed',
      from: '2026-12-01T00:00:00-03:00',
      to: '2026-12-08T00:00:00-03:00',
    });
    expect(errors).toHaveLength(0);
    expect(dto.status).toEqual(['booked', 'confirmed']);
  });

  it.each([
    ['vetId', { vetId: 'v1' }],
    ['specialtyId', { specialtyId: 'esp1' }],
    ['status', { status: 'reservada' }],
    ['from', { from: 'ayer' }],
    ['to', { to: '2026-13-40' }],
  ])('rechaza %s con formato inválido', async (property, query) => {
    const { errors } = await errorsFor(query);
    expect(errors.map((error) => error.property)).toEqual([property]);
  });
});
