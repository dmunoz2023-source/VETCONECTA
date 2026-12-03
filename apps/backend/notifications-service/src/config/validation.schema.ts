import * as Joi from 'joi';
import { internalKeySchema } from '@app/shared/config/env-fragments';

export const validationSchema = Joi.object({
  PORT: Joi.number().default(3005),

  // [X1] Falla al arrancar si falta la conexión a la base propia del servicio.
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().integer().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
  DB_SCHEMA: Joi.string().optional(),

  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),

  // [H1] Recordatorios
  REMINDER_LEAD_MINUTES: Joi.number().integer().min(1).default(1440),
  REMINDER_POLL_SECONDS: Joi.number().integer().min(1).default(300),
  REMINDER_MAX_ATTEMPTS: Joi.number().integer().min(1).default(3),
  REMINDER_RETRY_BASE_SECONDS: Joi.number().integer().min(0).default(30),
  INTERNAL_KEY: internalKeySchema,

  // Firebase: opcionales en desarrollo (envío simulado); obligatorios en producción.
  FIREBASE_PROJECT_ID: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.string().required(),
    otherwise: Joi.string().allow('').optional(),
  }),
  FIREBASE_CLIENT_EMAIL: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.string().email().required(),
    otherwise: Joi.string().allow('').optional(),
  }),
  FIREBASE_PRIVATE_KEY: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.string()
      .pattern(/-----BEGIN (RSA )?PRIVATE KEY-----/)
      .required()
      .messages({ 'string.pattern.base': 'FIREBASE_PRIVATE_KEY no tiene formato de clave privada' }),
    otherwise: Joi.string().allow('').optional(),
  }),
});
