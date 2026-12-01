import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ description: 'Contraseña actual del usuario.' })
  @IsString()
  @IsNotEmpty()
  currentPassword!: string;

  @ApiProperty({
    description: 'Nueva contraseña (mínimo 8 caracteres).',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  newPassword!: string;
}
