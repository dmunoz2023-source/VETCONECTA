import { ApiHideProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UpdateClientProfileDto {
  @ApiPropertyOptional({
    type: String,
    example: 'dueno.actualizado@vetconecta.cl',
    description: 'Nuevo correo electrónico del dueño (único en el sistema).',
  })
  @IsEmail({}, { message: 'El correo electrónico debe ser un email válido' })
  @MaxLength(255, { message: 'El correo electrónico no puede superar los 255 caracteres' })
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({
    type: String,
    example: '+56912345678',
    description: 'Nuevo teléfono de contacto del dueño.',
  })
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @Matches(/^\+?[0-9\s\-()]{7,20}$/, {
    message: 'El teléfono debe tener un formato válido (7 a 20 caracteres)',
  })
  @IsOptional()
  phone?: string;

  // Propiedades opcionales ocultas en Swagger para capturar y rechazar intentos de modificación indebida (BR-15)
  @ApiHideProperty()
  @IsOptional()
  rut?: string;

  @ApiHideProperty()
  @IsOptional()
  firstName?: string;

  @ApiHideProperty()
  @IsOptional()
  lastName?: string;

  @ApiHideProperty()
  @IsOptional()
  nombres?: string;

  @ApiHideProperty()
  @IsOptional()
  apellidos?: string;
}
