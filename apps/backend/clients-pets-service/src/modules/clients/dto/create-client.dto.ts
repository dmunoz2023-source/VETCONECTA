import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { PHONE_MESSAGE, PHONE_REGEX } from './phone.rule';

export class CreateClientDto {
  @ApiProperty({ example: '12.345.678-9', description: 'RUT del cliente.' })
  @IsString({ message: 'El RUT debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El RUT es obligatorio' })
  @Matches(/^(\d{1,2}\.\d{3}\.\d{3}[-][0-9kK]|\d{7,8}[-][0-9kK])$/, {
    message: 'El RUT debe tener un formato válido (ej: 12345678-9 o 12.345.678-K)',
  })
  rut!: string;

  @ApiProperty({ example: 'María', description: 'Nombre del cliente.' })
  @IsString({ message: 'El nombre debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  firstName!: string;

  @ApiProperty({ example: 'González', description: 'Apellido del cliente.' })
  @IsString({ message: 'El apellido debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'El apellido es obligatorio' })
  lastName!: string;

  @ApiProperty({ example: 'maria@vetconecta.cl', description: 'Correo electrónico.' })
  @IsEmail({}, { message: 'El correo electrónico debe ser un email válido' })
  @IsNotEmpty({ message: 'El correo electrónico es obligatorio' })
  email!: string;

  @ApiPropertyOptional({ example: '+56911111111', description: 'Teléfono de contacto.' })
  @IsString({ message: 'El teléfono debe ser una cadena de texto' })
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: 'Av. Alemania 1234', description: 'Dirección.' })
  @IsString({ message: 'La dirección debe ser una cadena de texto' })
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: 'Temuco', description: 'Comuna o distrito.' })
  @IsString({ message: 'La comuna o distrito debe ser una cadena de texto' })
  @IsOptional()
  district?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'UUID del usuario en auth-service asociado al cliente.',
  })
  @IsUUID('4', { message: 'El userId debe ser un UUID v4 válido' })
  @IsOptional()
  userId?: string;
}
