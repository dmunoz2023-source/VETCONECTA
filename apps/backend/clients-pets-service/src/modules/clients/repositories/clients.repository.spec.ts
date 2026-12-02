import { Repository } from 'typeorm';
import { Client } from '../entities/client.entity';
import { ClientsRepository } from './clients.repository';

describe('ClientsRepository', () => {
  it('normaliza puntos, guiones y minúsculas al buscar por RUT', async () => {
    const mockClient = {
      id: '22222222-2222-2222-2222-222222222222',
      userId: '55555555-5555-5555-5555-555555555553',
      rut: '12.345.678-K',
      active: true,
    } as Client;

    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(mockClient),
    };
    const repo = {
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    } as unknown as Repository<Client>;

    const repository = new ClientsRepository(repo);
    const found = await repository.findByRut(' 12.345.678-k ');

    expect(found).toBe(mockClient);
    expect(qb.where).toHaveBeenCalledWith(
      "UPPER(REPLACE(REPLACE(TRIM(client.rut), '.', ''), '-', '')) = :cleanRut",
      { cleanRut: '12345678K' },
    );
    expect(qb.andWhere).toHaveBeenCalledWith('client.active = true');
  });

  it('retorna null sin consultar si el RUT normalizado queda vacío', async () => {
    const repo = {
      createQueryBuilder: jest.fn(),
    } as unknown as Repository<Client>;

    const repository = new ClientsRepository(repo);
    await expect(repository.findByRut(' . - ')).resolves.toBeNull();
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('normaliza espacios y mayúsculas al buscar por correo electrónico', async () => {
    const mockClient = {
      id: '22222222-2222-2222-2222-222222222222',
      email: 'dueno1@vetconecta.cl',
    } as Client;

    const qb = {
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(mockClient),
    };
    const repo = {
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    } as unknown as Repository<Client>;

    const repository = new ClientsRepository(repo);
    const found = await repository.findByEmail('  DUENO1@VetConecta.cl ');

    expect(found).toBe(mockClient);
    expect(qb.where).toHaveBeenCalledWith(
      'LOWER(TRIM(client.email)) = :normalizedEmail',
      { normalizedEmail: 'dueno1@vetconecta.cl' },
    );
  });

  it('retorna null sin consultar si el correo queda vacío tras normalizar', async () => {
    const repo = {
      createQueryBuilder: jest.fn(),
    } as unknown as Repository<Client>;

    const repository = new ClientsRepository(repo);
    await expect(repository.findByEmail('   ')).resolves.toBeNull();
    expect(repo.createQueryBuilder).not.toHaveBeenCalled();
  });
});
