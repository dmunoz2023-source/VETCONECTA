import { ApiProperty } from '@nestjs/swagger';

export class TreatmentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  clinicalEventId!: string | null;

  @ApiProperty({ format: 'uuid' })
  petId!: string;

  @ApiProperty({ nullable: true })
  medication!: string | null;

  @ApiProperty({ nullable: true })
  dose!: string | null;

  @ApiProperty({ nullable: true })
  route!: string | null;

  @ApiProperty({ nullable: true, type: Number })
  frequencyHours!: number | null;

  @ApiProperty({ nullable: true, type: Number })
  durationDays!: number | null;

  @ApiProperty({ nullable: true, format: 'date-time' })
  startDate!: Date | null;

  @ApiProperty({ nullable: true })
  instructions!: string | null;

  @ApiProperty()
  active!: boolean;
}
