import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateClientDto } from './create-client.dto';
import { UpdateClientDto } from './update-client.dto';
import { UpdateClientProfileDto } from './update-client-profile.dto';

const phoneErrors = async (dto: new () => object, phone: string) => {
  const errors = await validate(plainToInstance(dto, { phone }), { skipMissingProperties: true });
  return errors.filter((error) => error.property === 'phone');
};

describe('Teléfono de clientes', () => {
  const dtos = [CreateClientDto, UpdateClientDto, UpdateClientProfileDto];

  it.each(['+56987654321', '+56 9 8765 4321', '987654321', '+56452123456'])('acepta %s', async (phone) => {
    for (const dto of dtos) expect(await phoneErrors(dto, phone)).toHaveLength(0);
  });

  it.each(['12783y12783y278191783', '(((((((((', '--------', '999999999999999', '12345678', '+56123456789'])(
    'rechaza %s',
    async (phone) => {
      for (const dto of dtos) expect(await phoneErrors(dto, phone)).toHaveLength(1);
    },
  );
});
