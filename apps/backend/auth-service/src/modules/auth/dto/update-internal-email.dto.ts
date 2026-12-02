import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, MaxLength } from 'class-validator';

export class UpdateInternalEmailDto {
  @ApiProperty({
    type: String,
    example: 'nuevo.dueno@vetconecta.cl',
    description: 'Nuevo correo electrónico del usuario.',
  })
  @IsEmail({}, { message: 'El correo electrónico debe ser un email válido' })
  @IsNotEmpty({ message: 'El correo electrónico es obligatorio' })
  @MaxLength(255, { message: 'El correo electrónico no puede superar los 255 caracteres' })
  email!: string;
}
