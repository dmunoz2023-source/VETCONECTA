import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({
    type: String,
    description: 'Refresh token específico a revocar. Si se omite, se revocan todas las sesiones activas del usuario.',
  })
  @IsOptional()
  @IsString({ message: 'El refreshToken debe ser texto' })
  @IsNotEmpty({ message: 'El refreshToken no puede estar vacío' })
  refreshToken?: string;
}
