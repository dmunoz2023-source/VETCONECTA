import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTreatmentDto {
  @ApiProperty({ description: 'Medication prescribed', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  medication!: string;

  @ApiProperty({ description: 'Prescribed dose', maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  dose!: string;

  @ApiProperty({ description: 'Administration route', maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  route!: string;

  @ApiProperty({ description: 'Hours between doses', minimum: 1 })
  @IsInt()
  @Min(1)
  frequencyHours!: number;

  @ApiProperty({ description: 'Treatment start date and time', format: 'date-time' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ description: 'Treatment duration in days', minimum: 1 })
  @IsInt()
  @Min(1)
  durationDays!: number;

  @ApiPropertyOptional({ description: 'Additional instructions' })
  @IsOptional()
  @IsString()
  instructions?: string;
}
