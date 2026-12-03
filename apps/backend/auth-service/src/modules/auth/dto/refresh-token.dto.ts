import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    type: String,
    description: 'Refresh token vigente emitido en /v1/auth/login o /v1/auth/refresh.',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString({ message: 'El refreshToken debe ser texto' })
  @IsNotEmpty({ message: 'Debe ingresar el refreshToken' })
  refreshToken!: string;
}
