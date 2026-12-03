import {
  internalKeySchema,
  jwtExpiresInSchema,
  jwtSecretSchema,
} from '@app/shared/config/env-fragments';

describe('env-fragments (validación de secretos al arrancar)', () => {
  const PLACEHOLDER_KEY = 'CAMBIAR_generar_clave_aleatoria';
  const PLACEHOLDER_SECRET = 'CAMBIAR_generar_secreto_aleatorio';

  describe('internalKeySchema', () => {
    it('acepta una clave aleatoria de 16 caracteres o más', () => {
      expect(internalKeySchema.validate('a'.repeat(16)).error).toBeUndefined();
      expect(internalKeySchema.validate('Zk3_9xQ-' + 'b'.repeat(40)).error).toBeUndefined();
    });

    it('rechaza una clave ausente, vacía o menor a 16 caracteres', () => {
      expect(internalKeySchema.validate(undefined).error).toBeDefined();
      expect(internalKeySchema.validate('').error).toBeDefined();
      expect(internalKeySchema.validate('a'.repeat(15)).error).toBeDefined();
    });

    it('rechaza el valor de ejemplo del .env.example', () => {
      const { error } = internalKeySchema.validate(PLACEHOLDER_KEY);
      expect(error?.message).toContain('valor de ejemplo');
    });
  });

  describe('jwtSecretSchema', () => {
    it('acepta un secreto de 32 caracteres o más', () => {
      expect(jwtSecretSchema.validate('s'.repeat(32)).error).toBeUndefined();
    });

    it('rechaza un secreto ausente, vacío o menor a 32 caracteres', () => {
      expect(jwtSecretSchema.validate(undefined).error).toBeDefined();
      expect(jwtSecretSchema.validate('').error).toBeDefined();
      expect(jwtSecretSchema.validate('s'.repeat(31)).error).toBeDefined();
    });

    it('rechaza el valor de ejemplo del .env.example', () => {
      const { error } = jwtSecretSchema.validate(PLACEHOLDER_SECRET);
      expect(error?.message).toContain('valor de ejemplo');
    });

    it('puede declararse opcional (JWT_REFRESH_SECRET) y aun así valida si viene', () => {
      const optional = jwtSecretSchema.optional();
      expect(optional.validate(undefined).error).toBeUndefined();
      expect(optional.validate('corto').error).toBeDefined();
    });
  });

  describe('jwtExpiresInSchema', () => {
    it.each(['30s', '15m', '1h', '7d'])('acepta el formato %s', (value) => {
      expect(jwtExpiresInSchema.validate(value).error).toBeUndefined();
    });

    it.each(['15', 'abc', '1w', '15 m', ''])('rechaza el formato "%s"', (value) => {
      expect(jwtExpiresInSchema.validate(value).error).toBeDefined();
    });

    it('rechaza el valor ausente', () => {
      expect(jwtExpiresInSchema.validate(undefined).error).toBeDefined();
    });
  });
});
