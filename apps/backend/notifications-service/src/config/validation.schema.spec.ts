import configuration from './configuration';
import { validationSchema } from './validation.schema';

describe('notifications configuration schema', () => {
  const validConfig = {
    DB_HOST: 'localhost',
    DB_USERNAME: 'service_user',
    DB_PASSWORD: 'service_password',
    DB_NAME: 'vetconecta',
    INTERNAL_KEY: 'internal-test-key-16',
  };

  it('requires database credentials and a valid INTERNAL_KEY', () => {
    expect(validationSchema.validate(validConfig).error).toBeUndefined();
    expect(
      validationSchema.validate({
        ...validConfig,
        DB_PASSWORD: undefined,
      }).error,
    ).toBeDefined();
    expect(
      validationSchema.validate({
        ...validConfig,
        INTERNAL_KEY: undefined,
      }).error,
    ).toBeDefined();
    expect(
      validationSchema.validate({
        ...validConfig,
        INTERNAL_KEY: 'CAMBIAR_ejemplo_largo',
      }).error,
    ).toBeDefined();
  });

  it('resolves internalKey from INTERNAL_KEY and defaults dbSchema to notifications', () => {
    const prevKey = process.env.INTERNAL_KEY;
    const prevSchema = process.env.DB_SCHEMA;

    try {
      delete process.env.DB_SCHEMA;
      process.env.INTERNAL_KEY = 'primary-key-123456';

      const loaded = configuration();
      expect(loaded.internalKey).toBe('primary-key-123456');
      expect(loaded.dbSchema).toBe('notifications');
    } finally {
      if (prevKey === undefined) delete process.env.INTERNAL_KEY;
      else process.env.INTERNAL_KEY = prevKey;

      if (prevSchema === undefined) delete process.env.DB_SCHEMA;
      else process.env.DB_SCHEMA = prevSchema;
    }
  });
});
