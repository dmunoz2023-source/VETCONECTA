import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiServiceUnavailableResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ERROR_RESPONSE_SCHEMA } from '@app/shared/swagger/error-response.schema';

const BY_STATUS = {
  400: ApiBadRequestResponse,
  401: ApiUnauthorizedResponse,
  403: ApiForbiddenResponse,
  404: ApiNotFoundResponse,
  409: ApiConflictResponse,
  422: ApiUnprocessableEntityResponse,
  503: ApiServiceUnavailableResponse,
} as const;

type ErrorStatus = keyof typeof BY_STATUS;

/** [M6] Documenta varias respuestas de error de una vez: `@ApiErrors({ 401: '...', 404: '...' })`. */
export const ApiErrors = (errors: Partial<Record<ErrorStatus, string>>) =>
  applyDecorators(
    ...(Object.entries(errors) as [string, string][]).map(([status, description]) =>
      BY_STATUS[Number(status) as ErrorStatus]({ description, schema: ERROR_RESPONSE_SCHEMA }),
    ),
  );

export const UNAUTHORIZED = 'UNAUTHORIZED: falta el token o expiró.';
export const FORBIDDEN_STAFF = 'FORBIDDEN: solo reception y admin (BR-14).';
export const INVALID_ID = 'VALIDATION_ERROR: un id no tiene formato UUID o el cuerpo es inválido.';
