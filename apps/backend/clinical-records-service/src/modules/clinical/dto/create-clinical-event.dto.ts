import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  IsPositive,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum ClinicalEventType {
  CONSULTATION = 'consultation',
  VACCINE = 'vaccine',
  CHECKUP = 'checkup',
}

export class CreateClinicalEventDto {
  @ApiProperty({ description: 'UUID v4 de la mascota', format: 'uuid', example: 'e1d5c29d-dd98-48ca-a74a-b4eb8608d021' })
  @IsUUID('4', { message: 'El ID de la mascota debe ser un UUID válido' })
  @IsNotEmpty()
  petId!: string;

  @ApiProperty({ enum: ClinicalEventType, description: 'Tipo de evento clínico', example: ClinicalEventType.CONSULTATION })
  @IsEnum(ClinicalEventType, {
    message: 'El tipo debe ser consultation, vaccine o checkup',
  })
  @IsNotEmpty()
  type!: ClinicalEventType;

  @ApiProperty({ description: 'Fecha del evento; no puede ser futura', format: 'date-time', example: '2026-12-02T10:30:00.000Z' })
  @IsDateString({}, { message: 'La fecha debe tener un formato ISO válido' })
  @IsNotEmpty()
  date!: string;

  @ApiProperty({ description: 'Peso de la mascota en kg; debe ser mayor a cero', minimum: 0, example: 4.2 })
  @IsNumber({}, { message: 'El peso debe ser numérico' })
  @IsPositive({ message: 'El peso en kg debe ser mayor a 0' })
  weightKg!: number;

  @ApiPropertyOptional({ description: 'Temperatura en °C, entre 30 y 45', minimum: 30, maximum: 45, example: 38.5 })
  @IsOptional()
  @IsNumber({}, { message: 'La temperatura debe ser numérica' })
  @Min(30, { message: 'La temperatura no es válida' })
  @Max(45, { message: 'La temperatura no es válida' })
  temperatureC?: number;

  @ApiPropertyOptional({ description: 'Motivo de la consulta', maxLength: 200, example: 'Control de rutina' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  @ApiProperty({ description: 'Observaciones clínicas', example: 'Control general sin novedades' })
  @IsString()
  @IsNotEmpty({ message: 'Las observaciones son obligatorias' })
  notes!: string;

  @ApiPropertyOptional({ description: 'Obligatorio solo para eventos vaccine', maxLength: 100, example: 'Triple felina' })
  @ValidateIf((dto: CreateClinicalEventDto) => dto.type === ClinicalEventType.VACCINE)
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la vacuna es obligatorio' })
  @MaxLength(100)
  vaccineName?: string;

  @ApiPropertyOptional({ description: 'Lote; obligatorio solo para eventos vaccine', maxLength: 50, example: 'L-123' })
  @ValidateIf((dto: CreateClinicalEventDto) => dto.type === ClinicalEventType.VACCINE)
  @IsString()
  @IsNotEmpty({ message: 'El lote de la vacuna es obligatorio' })
  @MaxLength(50)
  batch?: string;

  @ApiPropertyOptional({ description: 'Fecha de próxima dosis; obligatoria solo para eventos vaccine', format: 'date', example: '2027-12-01' })
  @ValidateIf((dto: CreateClinicalEventDto) => dto.type === ClinicalEventType.VACCINE)
  @IsDateString(
    {},
    { message: 'La fecha de próxima dosis debe tener un formato ISO válido' },
  )
  boosterDate?: string;

  @ApiPropertyOptional({ description: 'Obligatorio para consultation y checkup', maxLength: 200, example: 'Sano' })
  @ValidateIf(
    (dto: CreateClinicalEventDto) => dto.type !== ClinicalEventType.VACCINE,
  )
  @IsString()
  @IsNotEmpty({ message: 'El diagnóstico es obligatorio' })
  @MaxLength(200)
  diagnosis?: string;

  @ApiPropertyOptional({ description: 'Fecha de próximo control; obligatoria para consultation y checkup', format: 'date', example: '2027-01-15' })
  @ValidateIf(
    (dto: CreateClinicalEventDto) => dto.type !== ClinicalEventType.VACCINE,
  )
  @IsDateString(
    {},
    { message: 'La fecha de próximo control debe tener un formato ISO válido' },
  )
  nextCheckup?: string;
}

// PUT reemplaza los datos del evento y requiere el mismo conjunto que la creación.
export class UpdateClinicalEventDto extends CreateClinicalEventDto {}
