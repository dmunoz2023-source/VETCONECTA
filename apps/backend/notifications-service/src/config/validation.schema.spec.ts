import configuration from './configuration';
import { validationSchema } from './validation.schema';

describe('notifications configuration schema', () => {
  const validConfig = {
    DB_HOST: 'localhost',
    DB_USERNAME: 'service_user',
    DB_PASSWORD: 'service_password',
    DB_NAME: 'vetconecta',
    INTERNAL_API_KEY: 'internal-test-key',
  };

  it('requires database credentials and an internal API key', () => {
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
        INTERNAL_API_KEY: undefined,
      }).error,
    ).toBeDefined();
  });

  it('resolves internalKey from INTERNAL_API_KEY fallback and defaults dbSchema to notifications', () => {
    const prevKey = process.env.INTERNAL_KEY;
    const prevApiKey = process.env.INTERNAL_API_KEY;
    const prevSchema = process.env.DB_SCHEMA;

    try {
      delete process.env.INTERNAL_KEY;
      delete process.env.DB_SCHEMA;
      process.env.INTERNAL_API_KEY = 'api-key-only';

      const fromApiKey = configuration();
      expect(fromApiKey.internalKey).toBe('api-key-only');
      expect(fromApiKey.dbSchema).toBe('notifications');

      process.env.INTERNAL_KEY = 'primary-key';
      expect(configuration().internalKey).toBe('primary-key');
    } finally {
      if (prevKey === undefined) delete process.env.INTERNAL_KEY;
      else process.env.INTERNAL_KEY = prevKey;

      if (prevApiKey === undefined) delete process.env.INTERNAL_API_KEY;
      else process.env.INTERNAL_API_KEY = prevApiKey;

      if (prevSchema === undefined) delete process.env.DB_SCHEMA;
      else process.env.DB_SCHEMA = prevSchema;
    }
  });
});
