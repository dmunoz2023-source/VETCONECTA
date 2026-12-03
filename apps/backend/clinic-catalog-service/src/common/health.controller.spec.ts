import { ConfigService } from '@nestjs/config';
import { HealthController } from './health.controller';

describe('HealthController (G3)', () => {
  it('informa que el servicio levantó y el esquema al que quedó conectado', () => {
    const config = { get: () => 'catalog' } as unknown as ConfigService<never, true>;

    expect(new HealthController(config).check()).toEqual({
      status: 'ok',
      service: 'clinic-catalog-service',
      schema: 'catalog',
    });
  });
});
