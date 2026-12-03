/**
 * Teléfono chileno: 9 dígitos que parten entre 2 y 9, con o sin +56, y espacios opcionales.
 * El panel aplica la misma regla (utils/phone.ts). Vacío se acepta: el teléfono es opcional al crear.
 */
export const PHONE_REGEX = /^\s*$|^\s*(\+?56 *)?[2-9]( *\d){8}\s*$/;
export const PHONE_MESSAGE = 'El teléfono debe ser un número chileno de 9 dígitos (ej: +56987654321)';
