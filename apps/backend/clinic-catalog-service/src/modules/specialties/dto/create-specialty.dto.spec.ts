import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateSpecialtyDto } from './create-specialty.dto';

const check = async (name: string) => {
  const dto = plainToInstance(CreateSpecialtyDto, { name, durationMinutes: 30 });
  return { dto, errors: await validate(dto) };
};

describe('CreateSpecialtyDto [M4]', () => {
  it('recorta los espacios del nombre', async () => {
    const { dto, errors } = await check('  Cirugía ');
    expect(dto.name).toBe('Cirugía');
    expect(errors).toHaveLength(0);
  });

  it('rechaza un nombre que solo tiene espacios', async () => {
    const { errors } = await check('   ');
    expect(errors.map((error) => error.property)).toEqual(['name']);
  });
});
