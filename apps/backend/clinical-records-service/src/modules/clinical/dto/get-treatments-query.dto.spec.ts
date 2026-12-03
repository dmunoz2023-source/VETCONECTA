import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetTreatmentsQueryDto } from './get-treatments-query.dto';

describe('GetTreatmentsQueryDto', () => {
  it('defaults to active treatments when all is omitted', async () => {
    const dto = plainToInstance(GetTreatmentsQueryDto, {});

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.all).toBeUndefined();
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('transforms all=%s to %s', async (value, expected) => {
    const dto = plainToInstance(GetTreatmentsQueryDto, { all: value });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.all).toBe(expected);
  });

  it('rejects an invalid all value', async () => {
    const dto = plainToInstance(GetTreatmentsQueryDto, { all: 'yes' });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
