import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateSpecialtyDto {
  @ApiProperty({ example: 'Dermatología' })
  // Sin espacios sobrantes: evita nombres vacíos o duplicados como "Cirugía ".
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 30, minimum: 5, maximum: 480, description: 'Duración del bloque en minutos.' })
  @IsInt()
  @Min(5)
  @Max(480)
  durationMinutes: number;
}
