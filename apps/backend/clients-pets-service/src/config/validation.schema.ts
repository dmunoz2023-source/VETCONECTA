import * as Joi from 'joi';

/** [X1] Falla al arrancar si falta la conexión a la base. */
export const validationSchema = Joi.object({
  PORT: Joi.number().default(3002),
  AUTH_SERVICE_URL: Joi.string().uri().default('http://localhost:3001'),
  INTERNAL_KEY: Joi.string().optional(),
  INTERNAL_API_KEY: Joi.string().optional(),
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
});
