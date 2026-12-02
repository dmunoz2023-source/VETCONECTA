import * as Joi from 'joi';

/** Rechaza los valores de ejemplo de los .env.example (empiezan con CAMBIAR_). */
const notPlaceholder = /^(?!CAMBIAR_)/;

/** Clave compartida que viaja en la cabecera X-Internal-Key entre microservicios. */
export const internalKeySchema = Joi.string()
  .min(16)
  .pattern(notPlaceholder)
  .required()
  .messages({ 'string.pattern.base': '{{#label}} conserva el valor de ejemplo del .env.example' });

/** Secreto de firma del JWT. Debe ser el mismo en auth-service y api-gateway. */
export const jwtSecretSchema = Joi.string()
  .min(32)
  .pattern(notPlaceholder)
  .required()
  .messages({ 'string.pattern.base': '{{#label}} conserva el valor de ejemplo del .env.example' });

export const jwtExpiresInSchema = Joi.string()
  .pattern(/^\d+(s|m|h|d)$/)
  .required();