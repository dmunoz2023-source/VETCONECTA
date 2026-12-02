import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangeClientPasswordDto {
  @ApiProperty({
    type: String,
    example: 'contrasenaActual123',
    description: 'Contraseña actual del dueño.',
  })
  @IsString({ message: 'La contraseña actual debe ser texto' })
  @IsNotEmpty({ message: 'Debe ingresar la contraseña actual' })
  @MaxLength(72, { message: 'La contraseña actual no puede superar los 72 caracteres' })
  currentPassword!: string;

  @ApiProperty({
    type: String,
    example: 'nuevaContrasena123',
    description: 'Nueva contraseña (mínimo 6 caracteres, máximo 72 por límite de bcrypt).',
    minLength: 6,
    maxLength: 72,
  })
  @IsString({ message: 'La nueva contraseña debe ser texto' })
  @MinLength(6, { message: 'La nueva contraseña debe tener al menos 6 caracteres' })
  @MaxLength(72, { message: 'La nueva contraseña no puede superar los 72 caracteres' })
  newPassword!: string;
}
