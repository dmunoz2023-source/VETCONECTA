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
});
