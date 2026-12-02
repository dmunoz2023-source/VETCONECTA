import * as Joi from 'joi';
import {
  internalKeySchema,
  jwtExpiresInSchema,
  jwtSecretSchema,
} from '@app/shared/config/env-fragments';

export const validationSchema = Joi.object({
  PORT: Joi.number().default(3001),
  JWT_SECRET: jwtSecretSchema,
  // Opcional: si no se define se usa JWT_SECRET. Si se define, mismas reglas que JWT_SECRET.
  JWT_REFRESH_SECRET: jwtSecretSchema.optional(),
  JWT_ACCESS_EXPIRES_IN: jwtExpiresInSchema.optional().default('15m'),
  JWT_REFRESH_EXPIRES_IN: jwtExpiresInSchema.optional().default('7d'),
  CLIENTS_SERVICE_URL: Joi.string().uri().required(),
  INTERNAL_KEY: internalKeySchema,
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
});
